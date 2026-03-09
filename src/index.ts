// Sentry import
import "./instrument";

import { cors as corsplugin } from "@elysiajs/cors";
import { swagger } from "@elysiajs/swagger";
import { Elysia, t } from "elysia";
import { pinoLogger } from "./config/logging";
import { minioClient, setupMinioLifecycle } from "./config/minio-client";
import { HOSTNAME, PORT } from "./constants/server";
import { files } from "./routes/files";
import { health } from "./routes/health";
import { jobStatus } from "./routes/jobStatus";
import { transcodeAlbumRoute } from "./routes/transcodeAlbum";
import { transcodeTrackRoute } from "./routes/transcodeTrack";
import { sentryRouteErrorCapture } from "./utils/sentryRouteErrorCapture";
import { workerEvents } from "./workers/logging";
import { gracefulWorkersShutdown } from "./workers/shutdown";

export const app = new Elysia()
  .use(corsplugin())
  .use(pinoLogger.into())
  .use(
    swagger({
      documentation: {
        info: {
          title: "catalog transcode API",
          version: "1.0.0",
          description: "API for transcoding + downloading tracks on Catalog",
          license: {
            name: "Proprietary",
            url: "https://catalog.works/terms",
          },
        },
      },
    }),
  )
  .use(
    sentryRouteErrorCapture({
      includeRequestDetails: true,
      includeBodies: true,
      captureParseErrors: true,
      captureValidationErrors: true,
    }),
  )
  .use(health)
  .use(files)
  .use(transcodeTrackRoute)
  .use(transcodeAlbumRoute)
  .use(jobStatus)

  .listen({
    hostname: HOSTNAME,
    port: PORT,
  });

console.log(
  `
  (ง ๏︵๏)ง catalog transcode API v1:  ${app.server?.hostname}:${app.server?.port}
  current time (local): ${new Date().toLocaleString()}
  current time (UTC): ${new Date().toLocaleString("en-US", { timeZone: "UTC" })}
  `,
);

// Ensure bucket policy is set
await setupMinioLifecycle(minioClient);

// Start the worker processes
workerEvents();

// Shutdown
process.on("SIGINT", () => {
  gracefulWorkersShutdown("SIGINT");
});
process.on("SIGTERM", () => {
  gracefulWorkersShutdown("SIGTERM");
});
