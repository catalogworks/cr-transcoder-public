import type { Job, Queue } from "bullmq";
import { transcodeAlbumQueue, transcodeTrackQueue } from "../config/queue";
import type { JobType } from "../types/types";

export const getJobQueueByType = (jobType: JobType): Queue => {
  switch (jobType) {
    case "transcodeTrack":
      return transcodeTrackQueue;
    case "transcodeAlbum":
      return transcodeAlbumQueue;
    default:
      throw new Error(`Invalid job type: ${jobType}`);
  }
};
