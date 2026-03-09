import path from "node:path";
import { type Job, Worker } from "bullmq";
import {
  type AudioInfoOptions,
  type FfmpegAudioInfo,
  getAudioInfo,
  transcodeToReadableStream,
} from "../../lib/ffmpegwrapper";
import { MINIO_BUCKET, MINIO_TEMP_BUCKET } from "../config/minio-client";
import { TRANSCODE_TRACK_QUEUE_NAME } from "../config/queue";
import { redisConnectionJobs } from "../config/redis";
import type { TrackTranscodeJob, TranscodeJob } from "../types/types";
import { downloadTrackFiles } from "../utils/downloadFile";
import {
  getFileExtensionAudio,
  getFileExtensionImage,
  getImageFormatFromMime,
  getOutputFormatMimeType,
} from "../utils/fileUtils";
import { initJobEvents } from "../utils/jobEvents";
import { createScopedClog } from "../utils/logging";
import {
  checkIfFileExistsInMinio,
  fetchMinioTempStreamAsBuffer,
  fetchMinioTempStreamAsReadableStream,
  fetchSharedFileURLFromMinio,
} from "../utils/minioFetchers";
import {
  copyMinioObject,
  createMinioZipArchiveWithArchiver,
  saveToMinioReadableStream,
} from "../utils/minioMutators";
import { getMinioTempPath, getMinioTrackPath } from "../utils/minioPath";
import { sentryCaptureWorkerError } from "../utils/sentryCaptureWorkerError";

export const trackLogger = createScopedClog("[trackTranscoderWorker]");

async function retryGetAudioInfo(
  filePath: string,
  options?: AudioInfoOptions,
  retries = 3,
): Promise<FfmpegAudioInfo[]> {
  try {
    return await getAudioInfo(filePath, options);
  } catch (error) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return retryGetAudioInfo(filePath, options, retries - 1);
    }
    throw error;
  }
}
const trackTranscoderProcessor = async (job: Job<TrackTranscodeJob>) => {
  job.updateProgress(2);

  trackLogger(
    "green",
    "observe",
    "info",
    `Processing job ${job.id} for track ${job.data.trackId}`,
  );

  const minioPath = getMinioTrackPath(job.data);
  const minioTempPath = getMinioTempPath(job.id as string);

  try {
    // check if this track has already been encoded in this format and available on minio
    // if yes, return the url of the track
    // if no, continue with the encoding

    const doesExist = await checkIfFileExistsInMinio(minioPath);

    console.log("doesExist", doesExist);

    if (doesExist) {
      trackLogger(
        "green",
        "observe",
        "info",
        `Track ${job.data.trackId} has already been encoded in ${job.data.outputFormat} format`,
      );

      const minioURL = await fetchSharedFileURLFromMinio(minioPath);

      trackLogger(
        "green",
        "observe",
        "info",
        `Track ${job.data.trackId} is available at ${minioURL}`,
      );

      job.updateProgress(100);

      return minioURL;
    }

    // encode the track

    // download input files
    const downloadResponse = await downloadTrackFiles(job.data);

    const artworkFormat = getImageFormatFromMime(
      downloadResponse.imageFile.contentType || "image/jpeg",
    );

    console.log("downloadResponse", downloadResponse);

    const inputFileStream = await fetchMinioTempStreamAsReadableStream(
      downloadResponse.audioFile.tempPath,
    );

    // fetch album art as buffer for pass to transcoder
    const albumArtBuffer = await fetchMinioTempStreamAsBuffer(
      downloadResponse.imageFile.tempPath,
    );

    job.updateProgress(20);

    // transcode
    const outputStream = await transcodeToReadableStream(inputFileStream, {
      inputFormat: job.data.inputFormat,
      outputFormat: job.data.outputFormat,
      mp3Bitrate: job.data.mp3Bitrate,
      albumArt: albumArtBuffer,
      mp4Codec: job.data.mp4Codec,
      metadata: job.data.metadata,
      stripExistingMetadata: true,
    });

    const outputAudioMime = getOutputFormatMimeType(job.data.outputFormat);

    trackLogger("blue", "observe", "info", `Output path: ${minioPath}`);

    const metadata = job.data.metadata;
    const outputAudioExtension = getFileExtensionAudio(job.data.outputFormat);

    // update filename to artist - title
    const formattedAudioName = `${metadata.artist} - ${metadata.title}${outputAudioExtension}`;
    const outputAudioFullPath = path.join(minioPath, formattedAudioName);

    trackLogger(
      "blue",
      "observe",
      "info",
      `Output path: ${outputAudioFullPath}`,
    );

    const outputImageExtension = getFileExtensionImage(artworkFormat);
    const outputImageFullPath = path.join(
      minioPath,
      `cover${outputImageExtension}`,
    );
    trackLogger(
      "blue",
      "observe",
      "info",
      `Output path: ${outputImageFullPath}`,
    );

    // copy image to folder
    const imageMoveRes = await copyMinioObject(
      MINIO_TEMP_BUCKET,
      downloadResponse.imageFile.tempPath,
      MINIO_BUCKET,
      outputImageFullPath,
    );

    const saveResult = await saveToMinioReadableStream(
      MINIO_BUCKET,
      outputAudioFullPath,
      outputStream,
      downloadResponse.audioFile.fileSize,
      outputAudioMime,
      job.data.audioTxId || "",
      job.id as string,
    );

    // // ensure file exists post-op
    // try {
    //   await fs.access(outputFile);
    // } catch (error) {
    //   trackLogger(
    //     "red",
    //     "observe",
    //     "error",
    //     `Output file does not exist or is not accessible: ${outputFile}`,
    //   );

    //   throw error;
    // }

    job.updateProgress(40);

    // get metadata
    // const metadata = await retryGetAudioInfo(outputFile);
    // trackLogger(
    //   "green",
    //   "observe",
    //   "info",
    //   `Metadata for job ${job.id}: ${metadata}`,
    // );

    job.updateProgress(80);

    // create zip
    const zip = await createMinioZipArchiveWithArchiver({
      sourceBucket: MINIO_BUCKET,
      sourcePath: minioPath,
      destBucket: MINIO_BUCKET,
      destPath: `${minioPath}/archive.zip`,
    });

    // get the url of the track
    const minioURL = await fetchSharedFileURLFromMinio(minioPath);

    job.updateProgress(100);

    return minioURL;
  } catch (error) {
    console.log("error", error);
    trackLogger(
      "red",
      "observe",
      "error",
      `Error processing job ${job.id} for track ${job.data.trackId}`,
    );
    sentryCaptureWorkerError({
      workerName: "trackTranscoderWorker",
      error,
      jobId: job.id || "",
    });

    throw error;
  } finally {
    // try {
    //   await fs.unlink(inputFile);
    //   await fs.unlink(outputFile);
    // } catch (error) {
    //   trackLogger(
    //     "red",
    //     "observe",
    //     "error",
    //     `Error cleaning up temporary files for job ${job.id} for track ${job.data.inputUrl}`,
    //   );
    // }

    trackLogger(
      "green",
      "observe",
      "info",
      `Completed processing job ${job.id} for track ${job.data.trackId}`,
    );
  }
};

export const trackTranscoderWorker = new Worker(
  TRANSCODE_TRACK_QUEUE_NAME,
  trackTranscoderProcessor,
  {
    connection: redisConnectionJobs,
    concurrency: 30,
  },
);

export const trackTranscoderWorkerEvents = initJobEvents(
  trackTranscoderWorker,
  "trackTranscoderWorker",
);
