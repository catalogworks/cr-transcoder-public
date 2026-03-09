import {
  transcodeAlbumChunkQueue,
  transcodeAlbumCoordinatorQueue,
} from "../config/queue";
import type { AlbumChunkJob, AlbumCoordinatorJob } from "../types/types";
import type { AlbumTranscodeJob } from "../types/types";
import { chunkArray } from "./array";
import { generateJobId } from "./jobId";

// environment variable to override chunking threshold for memory-constrained environments
const LARGE_ALBUM_THRESHOLD = Number.parseInt(
  process.env.ALBUM_CHUNKING_THRESHOLD || "15",
  10,
); // albums with 15+ tracks get chunked
const CHUNK_SIZE = Number.parseInt(process.env.ALBUM_CHUNK_SIZE || "3", 10); // Process 3 tracks per chunk

export const shouldUseChunkedProcessing = (trackCount: number): boolean => {
  return trackCount >= LARGE_ALBUM_THRESHOLD;
};

export const createAlbumChunkJobs = async (
  albumJob: AlbumTranscodeJob,
): Promise<{ coordinatorJobId: string }> => {
  if (!shouldUseChunkedProcessing(albumJob.tracks.length)) {
    throw new Error("Album does not require chunked processing");
  }

  // Split tracks into chunks
  const trackChunks = chunkArray(albumJob.tracks, CHUNK_SIZE);

  // Create chunk jobs
  const chunkJobIds: string[] = [];

  for (let i = 0; i < trackChunks.length; i++) {
    const chunkJob: AlbumChunkJob = {
      type: "albumChunk",
      parentJobId: albumJob.id,
      releaseId: albumJob.releaseId,
      artworkTxId: albumJob.artworkTxId,
      albumMetadata: albumJob.metadata,
      outputFormat: albumJob.outputFormat,
      mp3Bitrate: albumJob.mp3Bitrate,
      mp4Codec: albumJob.mp4Codec,
      chunkIndex: i,
      totalChunks: trackChunks.length,
      tracks: trackChunks[i],
      id: "",
      status: "pending",
      retries: 0,
    };

    const chunkJobId = `chunk-${albumJob.id}-${i}`;
    chunkJob.id = chunkJobId;

    const bullJob = await transcodeAlbumChunkQueue.add(
      "transcodeChunk",
      chunkJob,
      {
        jobId: chunkJobId,
        priority: 10, // Higher priority for chunk jobs
      },
    );

    const jobId = bullJob.id;
    if (jobId) {
      chunkJobIds.push(jobId);
    }
  }

  // Create coordinator job
  const coordinatorJob: AlbumCoordinatorJob = {
    type: "albumCoordinator",
    originalJobId: albumJob.id,
    releaseId: albumJob.releaseId,
    artworkTxId: albumJob.artworkTxId,
    metadata: albumJob.metadata,
    outputFormat: albumJob.outputFormat,
    mp3Bitrate: albumJob.mp3Bitrate,
    mp4Codec: albumJob.mp4Codec,
    totalChunks: trackChunks.length,
    chunkJobIds,
    id: "",
    status: "pending",
    retries: 0,
  };

  const coordinatorJobId = `coordinator-${albumJob.id}`;
  coordinatorJob.id = coordinatorJobId;

  const coordinatorBullJob = await transcodeAlbumCoordinatorQueue.add(
    "coordinateAlbum",
    coordinatorJob,
    {
      jobId: coordinatorJobId,
      priority: 5, // Lower priority - runs after chunks
      delay: 5000, // Give chunk jobs time to start
    },
  );

  const finalJobId = coordinatorBullJob.id;
  if (!finalJobId) {
    throw new Error("Failed to create coordinator job");
  }

  return {
    coordinatorJobId: finalJobId,
  };
};
