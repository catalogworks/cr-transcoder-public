import { type Job, Worker } from "bullmq";
import { transcodeToReadableStream } from "../../lib/ffmpegwrapper";
import { MINIO_BUCKET, MINIO_TEMP_BUCKET } from "../config/minio-client";
import { TRANSCODE_ALBUM_CHUNK_QUEUE_NAME } from "../config/queue";
import { redisConnectionJobs } from "../config/redis";
import type { AlbumChunkJob } from "../types/types";
import {
  type AlbumDownloadResult,
  downloadAlbumFilesSequential,
} from "../utils/downloadFile";
import {
  getImageFormatFromMime,
  getOutputFormatMimeType,
} from "../utils/fileUtils";
import { initJobEvents } from "../utils/jobEvents";
import { createScopedClog } from "../utils/logging";
import { logMemoryUsage } from "../utils/memoryMonitor";
import {
  fetchMinioTempStreamAsBuffer,
  fetchMinioTempStreamAsReadableStream,
} from "../utils/minioFetchers";
import { saveToMinioReadableStream } from "../utils/minioMutators";
import { getMinioAlbumTrackPath } from "../utils/minioPath";
import { sentryCaptureWorkerError } from "../utils/sentryCaptureWorkerError";

export const albumChunkLogger = createScopedClog("[albumChunkWorker]");

const albumChunkProcessor = async (job: Job<AlbumChunkJob>) => {
  job.updateProgress(2);

  // Log initial memory usage
  logMemoryUsage(`albumChunk-${job.id}-start`);

  albumChunkLogger(
    "green",
    "observe",
    "info",
    `Processing album chunk job ${job.id} for release ${job.data.releaseId}, chunk ${job.data.chunkIndex + 1}/${job.data.totalChunks}`,
  );

  try {
    // Create a synthetic album job for this chunk to reuse existing download logic
    const chunkAlbumJob = {
      type: "album" as const,
      releaseId: job.data.releaseId,
      artworkTxId: job.data.artworkTxId,
      metadata: job.data.albumMetadata,
      tracks: job.data.tracks,
      inputFormat: job.data.tracks[0]?.inputFormat || "flac",
      outputFormat: job.data.outputFormat,
      mp3Bitrate: job.data.mp3Bitrate,
      mp4Codec: job.data.mp4Codec,
      id: job.id as string,
      status: "processing" as const,
      retries: 0,
    };

    // Download files for this chunk only (one by one to minimize memory usage)
    const downloadResponse: AlbumDownloadResult =
      await downloadAlbumFilesSequential(chunkAlbumJob);

    logMemoryUsage(`albumChunk-${job.id}-post-download`);

    const artworkFormat = getImageFormatFromMime(
      downloadResponse.imageFile.contentType || "image/jpeg",
    );

    job.updateProgress(15);

    // Fetch album art buffer once for all tracks in this chunk
    const albumArtBuffer = await fetchMinioTempStreamAsBuffer(
      downloadResponse.imageFile.tempPath,
    );

    job.updateProgress(20);

    const progressPerTrack = 60 / job.data.tracks.length; // 20% to 80% for transcoding

    // Process tracks sequentially to minimize memory usage
    for (let i = 0; i < job.data.tracks.length; i++) {
      const track = job.data.tracks[i];
      const trackFile = downloadResponse.trackFiles[i];

      if (!trackFile) {
        throw new Error(`No temp file found for track ${track.trackId}`);
      }

      const trackPath = getMinioAlbumTrackPath(chunkAlbumJob, track.trackId, {
        artist: track.metadata.artist,
        title: track.metadata.title,
      });

      albumChunkLogger(
        "cyan",
        "observe",
        "info",
        `Processing track ${track.trackId} (${i + 1}/${job.data.tracks.length}) from ${trackFile.tempPath}`,
      );

      // Get input stream
      const inputStream = await fetchMinioTempStreamAsReadableStream(
        trackFile.tempPath,
      );

      // Transcode track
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

      // Save transcoded track
      const outputMime = getOutputFormatMimeType(job.data.outputFormat);
      await saveToMinioReadableStream(
        MINIO_BUCKET,
        trackPath,
        outputStream,
        0, // we don't know the size of the stream
        outputMime,
        track.audioTxId || track.audioIpfsHash || "",
        job.id as string,
      );

      // Update progress
      const currentProgress = 20 + (i + 1) * progressPerTrack;
      job.updateProgress(Math.min(80, Math.floor(currentProgress)));

      albumChunkLogger(
        "green",
        "observe",
        "info",
        `Completed track ${track.trackId} (${i + 1}/${job.data.tracks.length})`,
      );
    }

    job.updateProgress(100);

    // Final memory log
    logMemoryUsage(`albumChunk-${job.id}-complete`);

    albumChunkLogger(
      "green",
      "observe",
      "info",
      `Completed album chunk job ${job.id} for release ${job.data.releaseId}, chunk ${job.data.chunkIndex + 1}/${job.data.totalChunks}`,
    );

    return { success: true, tracksProcessed: job.data.tracks.length };
  } catch (error) {
    albumChunkLogger(
      "red",
      "observe",
      "error",
      `Error processing album chunk job ${job.id} for release ${job.data.releaseId}`,
      error,
    );
    sentryCaptureWorkerError({
      workerName: "albumChunkWorker",
      error,
      jobId: job.id || "",
    });
    throw error;
  }
};

export const albumChunkWorker = new Worker(
  TRANSCODE_ALBUM_CHUNK_QUEUE_NAME,
  albumChunkProcessor,
  {
    connection: redisConnectionJobs,
    concurrency: 5,
    limiter: {
      max: 2,
      duration: 1000,
    },
  },
);

export const albumChunkWorkerEvents = initJobEvents(
  albumChunkWorker,
  "albumChunkWorker",
);
