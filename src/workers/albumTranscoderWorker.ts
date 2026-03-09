import { type Job, Worker } from "bullmq";
import { transcodeToReadableStream } from "../../lib/ffmpegwrapper";
import { MINIO_BUCKET, MINIO_TEMP_BUCKET } from "../config/minio-client";
import { TRANSCODE_ALBUM_QUEUE_NAME } from "../config/queue";
import { redisConnectionJobs } from "../config/redis";
import type { AlbumTranscodeJob } from "../types/types";
import {
  createAlbumChunkJobs,
  shouldUseChunkedProcessing,
} from "../utils/albumChunking";
import { chunkArray } from "../utils/array";
import {
  type AlbumDownloadResult,
  downloadAlbumFiles,
} from "../utils/downloadFile";
import {
  getFileExtensionAudio,
  getFileExtensionImage,
  getImageFormatFromMime,
  getOutputFormatMimeType,
} from "../utils/fileUtils";
import { initJobEvents } from "../utils/jobEvents";
import { createScopedClog } from "../utils/logging";
import { logMemoryUsage } from "../utils/memoryMonitor";
import {
  checkIfFileExistsInMinio,
  fetchMinioTempStreamAsBuffer,
  fetchMinioTempStreamAsReadableStream,
  fetchSharedFileURLFromMinio,
} from "../utils/minioFetchers";
import {
  copyMinioObject,
  createMinioZipArchiveOptimized,
  saveToMinioReadableStream,
} from "../utils/minioMutators";
import { getMinioAlbumPath, getMinioAlbumTrackPath } from "../utils/minioPath";
import { getMinioTempPath } from "../utils/minioPath";
import { sentryCaptureWorkerError } from "../utils/sentryCaptureWorkerError";

export const albumLogger = createScopedClog("[albumTranscoderWorker]");

const MAX_BATCH_SIZE = 15;
const MIN_BATCH_SIZE = 5;

const calculateBatchSize = (totalTracks: number): number => {
  // small albums (less than 8 tracks) process one track at a time
  if (totalTracks <= 8) {
    return 1;
  }
  // medium albums (9 - 15 tracks) process 2 tracks at a time
  if (totalTracks <= 15) {
    return 2;
  }

  // this shouldn't be reached since albums > 15 tracks use chunked processing
  return Math.min(Math.ceil(totalTracks / 6), MAX_BATCH_SIZE);
};

const albumTranscoderProcessor = async (job: Job<AlbumTranscodeJob>) => {
  job.updateProgress(2);

  albumLogger(
    "green",
    "observe",
    "info",
    `Processing album job ${job.id} for release ${job.data.releaseId} with ${job.data.tracks.length} tracks`,
  );

  const albumPath = getMinioAlbumPath(job.data);
  const tempPath = getMinioTempPath(job.id as string);

  try {
    // check if album already exists
    const doesExist = await checkIfFileExistsInMinio(albumPath);

    if (doesExist) {
      const minioURL = await fetchSharedFileURLFromMinio(
        `${albumPath}/archive.zip`,
      );
      job.updateProgress(100);
      return minioURL;
    }

    // For large albums, delegate to chunked processing
    if (shouldUseChunkedProcessing(job.data.tracks.length)) {
      albumLogger(
        "cyan",
        "observe",
        "info",
        `Album has ${job.data.tracks.length} tracks, using chunked processing`,
      );

      const { coordinatorJobId } = await createAlbumChunkJobs(job.data);

      // Return the coordinator job ID instead of processing directly
      // The client can track the coordinator job for progress
      job.updateProgress(100);
      return {
        delegated: true,
        coordinatorJobId,
        message: `Large album delegated to chunked processing (${job.data.tracks.length} tracks)`,
      };
    }

    // download all files
    const downloadResponse: AlbumDownloadResult = await downloadAlbumFiles(
      job.data,
    );
    const artworkFormat = getImageFormatFromMime(
      downloadResponse.imageFile.contentType || "image/jpeg",
    );
    const artworkExtension = getFileExtensionImage(artworkFormat);

    job.updateProgress(10);

    // fetch album art buffer
    const albumArtBuffer = await fetchMinioTempStreamAsBuffer(
      downloadResponse.imageFile.tempPath,
    );

    job.updateProgress(12);

    const BATCH_SIZE = calculateBatchSize(job.data.tracks.length);
    albumLogger(
      "green",
      "observe",
      "info",
      `Processing album job ${job.id} with batch size of ${BATCH_SIZE}`,
    );
    const TRANSCODE_PROGRESS_RANGE = 67; // 12% to 79%
    const TRANSCODE_BASE_PROGRESS = 12;
    const trackBatches = chunkArray(job.data.tracks, BATCH_SIZE);
    const trackResults = [];
    const progressPerBatch = TRANSCODE_PROGRESS_RANGE / trackBatches.length;

    // process each track
    for (let batchIndex = 0; batchIndex < trackBatches.length; batchIndex++) {
      const batch = trackBatches[batchIndex];
      const batchResults = await Promise.all(
        batch.map(async (track, index) => {
          // find matching track file using trackId instead of index
          const trackFile = downloadResponse.trackFiles.find(
            (tf) => tf.trackOrReleaseId === track.trackId,
          );

          if (!trackFile) {
            throw new Error(`No temp file found for track ${track.trackId}`);
          }

          const trackPath = getMinioAlbumTrackPath(job.data, track.trackId, {
            artist: track.metadata.artist,
            title: track.metadata.title,
          });

          const inputStream = await fetchMinioTempStreamAsReadableStream(
            trackFile.tempPath,
          );

          albumLogger(
            "cyan",
            "observe",
            "info",
            `Processing track ${track.trackId} from ${trackFile.tempPath}`,
          );

          // transcode track
          const outputStream = await transcodeToReadableStream(inputStream, {
            inputFormat: track.inputFormat,
            outputFormat: job.data.outputFormat,
            mp3Bitrate: job.data.mp3Bitrate,
            mp4Codec: job.data.mp4Codec,
            albumArt: albumArtBuffer,
            albumArtFormat: artworkFormat ? artworkFormat : "jpg",
            metadata: {
              ...track.metadata,
            },
            stripExistingMetadata: true,
          });

          return { trackPath, outputStream, txId: track.audioTxId };
        }),
      );

      // process batch results sequentially
      for (const result of batchResults) {
        const outputMime = getOutputFormatMimeType(job.data.outputFormat);
        const outputExtension = getFileExtensionAudio(job.data.outputFormat);

        // save transcoded track
        await saveToMinioReadableStream(
          MINIO_BUCKET,
          result.trackPath,
          result.outputStream,
          0, // @note : we don't know the size of the stream
          outputMime,
          result.txId || "",
          job.id as string,
        );
      }

      trackResults.push(...batchResults);

      const currentProgress =
        TRANSCODE_BASE_PROGRESS + (batchIndex + 1) * progressPerBatch;
      job.updateProgress(Math.min(79, Math.floor(currentProgress)));
    }

    job.updateProgress(80);

    // Log memory before zip creation
    logMemoryUsage(`albumTranscoder-${job.id}-pre-zip`);

    // copy album artwork
    await copyMinioObject(
      MINIO_TEMP_BUCKET,
      downloadResponse.imageFile.tempPath,
      MINIO_BUCKET,
      `${albumPath}/cover${artworkExtension}`,
    );

    // create archive zip
    await createMinioZipArchiveOptimized({
      sourceBucket: MINIO_BUCKET,
      sourcePath: albumPath,
      destBucket: MINIO_BUCKET,
      destPath: `${albumPath}/archive.zip`,
    });

    // Log memory after zip creation
    logMemoryUsage(`albumTranscoder-${job.id}-post-zip`);

    job.updateProgress(100);

    const finalURL = await fetchSharedFileURLFromMinio(
      `${albumPath}/archive.zip`,
    );
    return finalURL;
  } catch (error) {
    albumLogger(
      "red",
      "observe",
      "error",
      `Error processing album job ${job.id} for release ${job.data.releaseId}`,
      error,
    );
    sentryCaptureWorkerError({
      workerName: "albumTranscoderWorker",
      error,
      jobId: job.id || "",
    });
    throw error;
  }
};

export const albumTranscoderWorker = new Worker(
  TRANSCODE_ALBUM_QUEUE_NAME,
  albumTranscoderProcessor,
  {
    connection: redisConnectionJobs,
    concurrency: 5,
    limiter: {
      max: 1,
      duration: 1000,
    },
    skipStalledCheck: true,
  },
);

export const albumTranscoderWorkerEvents = initJobEvents(
  albumTranscoderWorker,
  "albumTranscoderWorker",
);
