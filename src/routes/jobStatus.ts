import type Elysia from "elysia";
import { t } from "elysia";
import { AsyncEventIterator } from "../../lib/utils/AsyncEventIterator";
import type { JobType } from "../types/types";
import { authenticate } from "../utils/auth";
import { getJobQueueByType } from "../utils/jobData";
import {
  getJobProgressById,
  getJobProgressStreamById,
  getJobStatusById,
} from "../utils/jobProgress";

export const jobStatus = (app: Elysia) =>
  app
    .get(
      "/transcode/status/:id",
      async ({ query, params, set }) => {
        try {
          const id = params.id;
          if (!id) {
            set.status = "Bad Request";
            return "invalid request, missing id";
          }

          const type: JobType = (query.type as JobType) || "transcodeTrack";
          const result = await getJobStatusById(type, id.toString());
          return result;
        } catch (error) {
          console.error(error);
          set.status = "Internal Server Error";
          return {
            error: `failed to get job status for job ${params.id}: ${error}`,
          };
        }
      },
      {
        params: t.Object(
          {
            id: t.String(),
          },
          {
            description: "The job ID to get the status of",
          },
        ),
        query: t.Object(
          {
            type: t.Optional(t.String()),
          },
          {
            description:
              "The type of job to get the status of (defaults to track)",
          },
        ),
        response: {
          200: t.String(),
          400: t.String(),
          500: t.Object({
            error: t.String(),
          }),
        },
        detail: {
          summary: "get the status of a transcode job",
        },
      },
    )
    .get(
      "/transcode/progress/:id",
      async ({ query, params, set }) => {
        try {
          const id = params.id;
          if (!id) {
            set.status = "Bad Request";
            return "invalid request, missing id";
          }

          const type: JobType = (query.type as JobType) || "transcodeTrack";
          const progress = await getJobProgressById(type, id.toString());
          return progress;
        } catch (error) {
          console.error(error);
          set.status = 500;
          return {
            error: `failed to get job progress for job ${params.id}: ${error}`,
          };
        }
      },
      {
        params: t.Object(
          {
            id: t.String(),
          },
          {
            description: "The job ID to get the progress of",
          },
        ),
        query: t.Object(
          {
            type: t.Optional(t.String()),
          },
          {
            description:
              "The type of job to get the progress of (defaults to track)",
          },
        ),
        response: {
          200: t.Union([t.Number(), t.String(), t.Object({})]),
          400: t.String(),
          500: t.Object({
            error: t.String(),
          }),
        },
        detail: {
          summary: "get the progress of a transcode job",
        },
      },
    )
    .get(
      "/transcode/progress/stream/:id",
      async function* ({ query, params }) {
        try {
          const id = params.id;
          if (!id) {
            yield JSON.stringify({ error: "invalid request, missing id" });
            return;
          }

          const type = (query.type as JobType) || "transcodeTrack";
          const decodedId = decodeURIComponent(id);
          const sanitizedId = decodedId.toString().replace(/%20/g, " ");

          if (
            (await getJobStatusById(type, sanitizedId.toString())) ===
            "completed"
          ) {
            yield JSON.stringify({ status: "completed" });
            return;
          }

          const currentProgress = await getJobProgressById(
            type as JobType,
            sanitizedId.toString(),
          );
          yield JSON.stringify({ progress: currentProgress });

          const emitter = getJobProgressStreamById(
            type,
            sanitizedId.toString(),
          );
          const iterator = new AsyncEventIterator();
          emitter.on("progress", (data) => {
            if (data === 100) {
              iterator.push(
                JSON.stringify({ progress: data, status: "completed" }),
              );
              emitter.emit("close");
            }
          });

          emitter.on("error", (data) => {
            iterator.push(JSON.stringify({ error: data }));
          });

          emitter.on("close", () => {
            iterator.finish();
          });

          // use loop to yield values from iterator
          for await (const value of iterator) {
            yield `${value}\n`;
          }
        } catch (error) {
          yield JSON.stringify({ error: "failed to get job progress stream" });
        }
      },
      {
        params: t.Object(
          {
            id: t.String(),
          },
          {
            description: "The job ID to get the progress of",
          },
        ),
        query: t.Object(
          {
            type: t.Optional(t.String()),
          },
          {
            description:
              "The type of job to get the progress of (defaults to track)",
          },
        ),
        detail: {
          summary: "stream the progress of a transcode job",
          responses: {
            200: {
              description: "the stream of progress updates",
              content: {
                "text/event-stream": {
                  schema: {
                    type: "object",
                    properties: {
                      jobId: { type: "string" },
                      progress: { type: "number" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    )
    .delete(
      "/transcode/job/:id",
      async ({ query, params, set }) => {
        try {
          const id = params.id;
          if (!id) {
            set.status = "Bad Request";
            return "invalid request, missing id";
          }

          const type: JobType = (query.type as JobType) || "transcodeTrack";
          const queue = getJobQueueByType(type);
          const job = await queue.getJob(id);

          if (!job) {
            set.status = "Not Found";
            return `job ${id} not found`;
          }

          await job.remove();
          return {
            removed: true,
            jobId: id,
          };
        } catch (error) {
          console.error(error);
          set.status = "Internal Server Error";
          return {
            error: `failed to remove job ${params.id}: ${error}`,
          };
        }
      },
      {
        beforeHandle({ headers, set }) {
          return authenticate({
            headers: headers,
            set: set,
            adminOnly: true,
          });
        },

        params: t.Object({
          id: t.String(),
        }),
        query: t.Object({
          type: t.Optional(t.String()),
        }),
        response: {
          200: t.Object({
            removed: t.Boolean(),
            jobId: t.String(),
          }),
          400: t.String(),
          404: t.String(),
          500: t.Object({
            error: t.String(),
          }),
        },
        detail: {
          summary: "remove a transcode job",
          description: "admin only route to remove a job from the queue",
        },
      },
    );
