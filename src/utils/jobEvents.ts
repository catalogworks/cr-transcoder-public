import type { Worker } from "bullmq";
import { clog } from "./logging";

export const initJobEvents = (worker: Worker, logName: string) => {
	// BullMQ Worker Events
	return () => {
		worker.on("ready", () => {
			clog(`[${logName}]`, "blue", "observe", "info", "Worker is ready");
		});

		worker.on("completed", (job) => {
			clog(
				`[${logName}:${job.id}]`,
				"green",
				"happy",
				"info",
				`Job completed with result: ${job.returnvalue}`,
			);
		});

		worker.on("progress", (job, progress) => {
			clog(
				`[${logName}:${job.id}]`,
				"cyan",
				"observe",
				"info",
				`Job ${job.id} reported progress: ${progress}%`,
			);
		});

		worker.on("failed", (job, err) => {
			clog(
				`[${logName}:${job?.id}]`,
				"red",
				"sad",
				"error",
				`Job ${job?.id} failed with error: ${err.message}`,
			);
		});

		worker.on("error", (err) => {
			clog(
				`[${logName}]`,
				"red",
				"sad",
				"error",
				`Global worker error: ${err.message}`,
			);
		});

		worker.on("active", (job) => {
			clog(
				`[${logName}:${job.id}]`,
				"yellow",
				"suprised",
				"info",
				`Job ${job.id} is now active`,
			);
		});

		worker.on("drained", () => {
			clog(
				`[${logName}]`,
				"green",
				"yeah",
				"info",
				"Queue is drained, all jobs have been processed",
			);
		});
	};
};
