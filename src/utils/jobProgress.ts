import type { EventEmitter as EventEmitterType } from "node:events";
import { EventEmitter } from "node:events";
import type { JobProgress, Queue } from "bullmq";
import { QueueEvents } from "bullmq";
import { redisConnectionJobs } from "../config/redis";
import type { JobType } from "../types/types";
import { getJobQueueByType } from "./jobData";

export const createJobProgressStream = (
  queue: Queue,
  filterJobId?: string,
): EventEmitterType => {
  const emitter = new EventEmitter();
  const queueEvents = new QueueEvents(queue.name, {
    connection: redisConnectionJobs,
  });

  const handleJobProgress = (args: {
    jobId: string;
    data: JobProgress;
  }) => {
    const { jobId, data: progress } = args;
    if (filterJobId && jobId !== filterJobId) {
      return;
    }
    emitter.emit("progress", progress);
  };

  const handleJobFailure = (args: {
    jobId: string;
    failedReason: string;
  }) => {
    emitter.emit("error", {
      message: args.failedReason,
    });
  };

  const handleJobError = (error: Error) => {
    // @todo : add error mapping
    emitter.emit("error", error);
  };

  queueEvents.on("progress", handleJobProgress);
  queueEvents.on("error", handleJobError);
  queueEvents.on("failed", handleJobFailure);

  emitter.on("close", () => {
    queueEvents.removeListener("progress", handleJobProgress);
    queueEvents.removeListener("error", handleJobError);
    queueEvents.removeListener("failed", handleJobFailure);

    queueEvents
      .close()
      .catch((error) => console.error(`Error closing queueEvents: ${error}`));
  });

  return emitter;
};

export const getJobProgressStreamById = (jobType: JobType, jobId: string) => {
  try {
    return createJobProgressStream(getJobQueueByType(jobType), jobId);
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to get job progress stream: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export const getJobProgressById = async (jobType: JobType, jobId: string) => {
  try {
    const job = await getJobQueueByType(jobType).getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    return job.progress;
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to get job progress: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export const getJobStatusById = async (jobType: JobType, jobId: string) => {
  try {
    const job = await getJobQueueByType(jobType).getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    return job.getState();
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to get job status: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};
