import { type Job, Worker } from "bullmq";
import { MINIO_BUCKET, MINIO_TEMP_BUCKET } from "../config/minio-client";
import {
  TRANSCODE_ALBUM_COORDINATOR_QUEUE_NAME,
  transcodeAlbumChunkQueue,
} from "../config/queue";
import { redisConnectionJobs } from "../config/redis";
import type { AlbumCoordinatorJob } from "../types/types";
import { downloadArweaveOrFilebaseFile } from "../utils/downloadFile";
import {
  getFileExtensionImage,
  getImageFormatFromMime,
} from "../utils/fileUtils";
import { initJobEvents } from "../utils/jobEvents";
import { createScopedClog } from "../utils/logging";
import { logMemoryUsage } from "../utils/memoryMonitor";
import {
  checkIfFileExistsInMinio,
  fetchSharedFileURLFromMinio,
} from "../utils/minioFetchers";
import {
  copyMinioObject,
  createMinioZipArchiveWithBunS3,
} from "../utils/minioMutators";
import { sentryCaptureWorkerError } from "../utils/sentryCaptureWorkerError";

export const albumCoordinatorLogger = createScopedClog(
  "[albumCoordinatorWorker]",
);

const CHUNK_SIZE = 3; // Process 3 tracks per chunk to reduce memory usage

const albumCoordinatorProcessor = async (job: Job<AlbumCoordinatorJob>) => {
  job.updateProgress(2);

  albumCoordinatorLogger(
    "green",
    "observe",
    "info",
    `Starting album coordinator job ${job.id} for release ${job.data.releaseId}`,
  );

  const albumPath = `${MINIO_BUCKET}/releases/${job.data.releaseId}/${job.data.outputFormat}/${job.data.mp3Bitrate || job.data.mp4Codec || "default"}`;

  try {
    // Check if album already exists
    const doesExist = await checkIfFileExistsInMinio(albumPath);

    if (doesExist) {
      const minioURL = await fetchSharedFileURLFromMinio(
        `${albumPath}/archive.zip`,
      );
      job.updateProgress(100);
      return minioURL;
    }

    job.updateProgress(5);

    // Wait for all chunk jobs to complete
    albumCoordinatorLogger(
      "cyan",
      "observe",
      "info",
      `Waiting for ${job.data.chunkJobIds.length} chunk jobs to complete`,
    );

    // Poll for chunk job completion
    const pollInterval = 5000; // 5 seconds
    const maxWaitTime = 30 * 60 * 1000; // 30 minutes
    const startTime = Date.now();

    let allChunksComplete = false;
    while (!allChunksComplete && Date.now() - startTime < maxWaitTime) {
      const chunkStatuses = await Promise.all(
        job.data.chunkJobIds.map(async (chunkJobId) => {
          const chunkJob = await transcodeAlbumChunkQueue.getJob(chunkJobId);
          return chunkJob?.finishedOn
            ? "completed"
            : chunkJob?.failedReason
              ? "failed"
              : "pending";
        }),
      );

      const completedCount = chunkStatuses.filter(
        (status) => status === "completed",
      ).length;
      const failedCount = chunkStatuses.filter(
        (status) => status === "failed",
      ).length;

      if (failedCount > 0) {
        throw new Error(`${failedCount} chunk jobs failed`);
      }

      if (completedCount === job.data.chunkJobIds.length) {
        allChunksComplete = true;
      } else {
        // Update progress based on completed chunks
        const progress =
          5 + Math.floor((completedCount / job.data.chunkJobIds.length) * 70);
        job.updateProgress(progress);

        albumCoordinatorLogger(
          "cyan",
          "observe",
          "info",
          `${completedCount}/${job.data.chunkJobIds.length} chunks completed`,
        );

        await new Promise((resolve) => setTimeout(resolve, pollInterval));
      }
    }

    if (!allChunksComplete) {
      throw new Error("Timeout waiting for chunk jobs to complete");
    }

    job.updateProgress(80);

    // Copy album artwork (assume it was downloaded by one of the chunk jobs)
    // For now, we'll download it here - in a production system you might want to optimize this

    const artworkDownload = await downloadArweaveOrFilebaseFile(
      job.data.artworkTxId,
      job.data.releaseId,
      "image",
      "jpg",
    );

    const artworkFormat = getImageFormatFromMime(
      artworkDownload.contentType || "image/jpeg",
    );
    const artworkExtension = getFileExtensionImage(artworkFormat);

    await copyMinioObject(
      MINIO_TEMP_BUCKET,
      artworkDownload.tempPath,
      MINIO_BUCKET,
      `${albumPath}/cover${artworkExtension}`,
    );

    job.updateProgress(90);

    // Log memory before zip creation (this is often where OOM occurs)
    logMemoryUsage(`albumCoordinator-${job.id}-pre-zip`);

    // Create archive zip
    albumCoordinatorLogger(
      "cyan",
      "observe",
      "info",
      `Creating zip archive for ${job.data.releaseId} with ${job.data.totalChunks} chunks processed`,
    );

    await createMinioZipArchiveWithBunS3({
      sourceBucket: MINIO_BUCKET,
      sourcePath: albumPath,
      destBucket: MINIO_BUCKET,
      destPath: `${albumPath}/archive.zip`,
    });

    // Log memory after zip creation
    logMemoryUsage(`albumCoordinator-${job.id}-post-zip`);

    job.updateProgress(100);

    const finalURL = await fetchSharedFileURLFromMinio(
      `${albumPath}/archive.zip`,
    );

    albumCoordinatorLogger(
      "green",
      "observe",
      "info",
      `Completed album coordinator job ${job.id} for release ${job.data.releaseId}`,
    );

    return finalURL;
  } catch (error) {
    albumCoordinatorLogger(
      "red",
      "observe",
      "error",
      `Error processing album coordinator job ${job.id} for release ${job.data.releaseId}`,
      error,
    );
    sentryCaptureWorkerError({
      workerName: "albumCoordinatorWorker",
      error,
      jobId: job.id || "",
    });
    throw error;
  }
};

export const albumCoordinatorWorker = new Worker(
  TRANSCODE_ALBUM_COORDINATOR_QUEUE_NAME,
  albumCoordinatorProcessor,
  {
    connection: redisConnectionJobs,
    concurrency: 3, // Lower concurrency for coordinator jobs
    limiter: {
      max: 1,
      duration: 2000,
    },
  },
);

export const albumCoordinatorWorkerEvents = initJobEvents(
  albumCoordinatorWorker,
  "albumCoordinatorWorker",
);
