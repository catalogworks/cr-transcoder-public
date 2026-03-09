import { Queue, type QueueOptions } from "bullmq";
import type { AlbumChunkJob, AlbumCoordinatorJob } from "../types/types";
import type {
  AlbumTranscodeJob,
  TrackTranscodeJob,
  TranscodeJob,
} from "../types/types";
import { redisConnectionJobs } from "./redis";

export const thirtyDayTTL = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds
export const fiveMinutesTTL = 5 * 60 * 1000; // 5 minutes in milliseconds
export const twoMinutesTTL = 2 * 60 * 1000; // 2 minutes in milliseconds

export const TRANSCODE_TRACK_QUEUE_NAME = "transcodeTrackQueue";
export const TRANSCODE_ALBUM_QUEUE_NAME = "transcodeAlbumQueue";
export const TRANSCODE_ALBUM_CHUNK_QUEUE_NAME = "transcodeAlbumChunkQueue";
export const TRANSCODE_ALBUM_COORDINATOR_QUEUE_NAME =
  "transcodeAlbumCoordinatorQueue";

const queueOptions = {
  connection: redisConnectionJobs,
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: "exponential",
      delay: 1000,
    },
    removeOnComplete: {
      age: twoMinutesTTL,
    },
    removeOnFail: {
      age: fiveMinutesTTL,
    },
  },
};

export const transcodeTrackQueue = new Queue<TrackTranscodeJob>(
  TRANSCODE_TRACK_QUEUE_NAME,
  queueOptions,
);

export const transcodeAlbumQueue = new Queue<AlbumTranscodeJob>(
  TRANSCODE_ALBUM_QUEUE_NAME,
  queueOptions,
);

export const transcodeAlbumChunkQueue = new Queue<AlbumChunkJob>(
  TRANSCODE_ALBUM_CHUNK_QUEUE_NAME,
  queueOptions,
);

export const transcodeAlbumCoordinatorQueue = new Queue<AlbumCoordinatorJob>(
  TRANSCODE_ALBUM_COORDINATOR_QUEUE_NAME,
  queueOptions,
);
