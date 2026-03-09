import type Elysia from "elysia";
import { transcodeAlbumQueue } from "../config/queue";
import { getReleaseForDownloadQuery } from "../queries/getReleaseForDownload";
import { AlbumTranscodeBody, AlbumTranscodeMinimalBody } from "../types/body";
import type { AlbumTranscodeJob } from "../types/types";
import { authenticate } from "../utils/auth";
import { generateJobId } from "../utils/jobId";
import { checkIfTranscodedAlbumIsAvailable } from "../utils/jobUtils";
import { fetchSharedFileURLFromMinio } from "../utils/minioFetchers";

export const transcodeAlbumRoute = (app: Elysia) =>
  app.guard(
    {
      beforeHandle({ headers, set }) {
        return authenticate({
          headers: headers,
          set: set,
        });
      },
    },
    (app) =>
      app
        .post(
          "/transcode/album",
          async ({ body, set, headers, request }) => {
            try {
              if (!body) {
                set.status = 400;
                return {
                  error: "missing body",
                };
              }

              const formattedData: AlbumTranscodeJob = {
                type: "album",
                releaseId: body.releaseId,
                artworkTxId: body.artworkTxId,
                metadata: body.metadata,
                tracks: body.tracks,
                inputFormat: body.inputFormat,
                outputFormat: body.outputFormat,
                mp3Bitrate: body.mp3Bitrate,
                mp4Codec: body.mp4Codec,
                id: "",
                status: "pending",
                retries: 0,
              };

              // check if album already exists for this format and validate
              const checkResult =
                await checkIfTranscodedAlbumIsAvailable(formattedData);

              console.log("checkResult", checkResult);

              // if complete album exists and doesn't need an update, return the URL
              if (checkResult.isComplete && !checkResult.needsUpdate) {
                const fileURL = await fetchSharedFileURLFromMinio(
                  `${checkResult.tracks[0].path}/archive.zip`,
                );
                set.status = 200;
                return {
                  url: fileURL,
                };
              }

              // generate jobId and queue new job
              const jobId = generateJobId(formattedData);
              formattedData.id = jobId;

              const job = await transcodeAlbumQueue.add(
                "transcode",
                formattedData,
                {
                  jobId: jobId,
                },
              );

              set.status = 200;
              return {
                jobId: job.id,
              };
            } catch (error) {
              console.error(error);
              set.status = 500;
              return {};
            }
          },
          {
            body: AlbumTranscodeBody,
          },
        )
        .post(
          "/transcode/album/minimal",
          async ({ body, set, headers, request }) => {
            try {
              if (!body) {
                set.status = 400;
                return {
                  error: "missing body",
                };
              }

              // fetch album data
              const partialData = await getReleaseForDownloadQuery(
                body.releaseId,
              );

              const formattedData: AlbumTranscodeJob = {
                type: "album",
                releaseId: body.releaseId,
                artworkTxId: partialData.artworkTxId,
                metadata: partialData.metadata,
                tracks: partialData.tracks,
                inputFormat: partialData.inputFormat,
                outputFormat: body.outputFormat,
                mp3Bitrate: body.mp3Bitrate,
                mp4Codec: body.mp4Codec,
                // @todo : remove these
                id: "",
                status: "pending",
                retries: 0,
              };

              // check if album already exists for this format and validate
              const checkResult =
                await checkIfTranscodedAlbumIsAvailable(formattedData);

              console.log("checkResult", checkResult);

              // if complete album exists and doesn't need an update, return the URL
              if (checkResult.isComplete && !checkResult.needsUpdate) {
                const fileURL = await fetchSharedFileURLFromMinio(
                  `${checkResult.tracks[0].path}/archive.zip`,
                );
                set.status = 200;
                return {
                  url: fileURL,
                };
              }

              // generate jobId and queue new job
              const jobId = generateJobId(formattedData);
              formattedData.id = jobId;

              const job = await transcodeAlbumQueue.add(
                "transcode",
                formattedData,
                {
                  jobId: jobId,
                },
              );

              set.status = 200;
              return {
                jobId: job.id,
              };
            } catch (error) {
              console.error(error);
              set.status = 500;
              return {};
            }
          },
          {
            body: AlbumTranscodeMinimalBody,
          },
        ),
  );
