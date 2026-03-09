import type Elysia from "elysia";
import { transcodeTrackQueue } from "../config/queue";
import { getTrackForDownloadQuery } from "../queries/getTrackForDownload";
import { TrackTranscodeBody, TrackTranscodeMinimalBody } from "../types/body";
import type { TrackTranscodeJob, TranscodeJob } from "../types/types";
import { authenticate } from "../utils/auth";
import { generateJobId } from "../utils/jobId";
import { checkIfTranscodedTrackIsAvailable } from "../utils/jobUtils";
import { fetchSharedFileURLFromMinio } from "../utils/minioFetchers";

export const transcodeTrackRoute = (app: Elysia) =>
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
          "/transcode/track",
          async ({ body, set, headers, request }) => {
            try {
              if (!body) {
                set.status = 400;
                return {
                  error: "missing body",
                };
              }

              const formattedData: TrackTranscodeJob = {
                type: "track",
                trackId: body.trackId,
                audioTxId: body.audioTxId,
                artworkTxId: body.artworkTxId,
                metadata: body.metadata,
                inputFormat: body.inputFormat,
                outputFormat: body.outputFormat,
                mp3Bitrate: body.mp3Bitrate,
                mp4Codec: body.mp4Codec,
                // @todo : remove these
                id: "",
                status: "pending",
                retries: 0,
              };

              // generate job Id and validate
              const checkResult =
                await checkIfTranscodedTrackIsAvailable(formattedData);
              console.log("checkResult", checkResult);

              // if it exists and doesn't need an update, return the file URL
              if (checkResult.exists && !checkResult.needsUpdate) {
                const fileURL = await fetchSharedFileURLFromMinio(
                  `${checkResult.path}/archive.zip`,
                );
                console.log("fileURL", fileURL);
                set.status = 200;
                return {
                  url: fileURL,
                };
              }

              const jobId = generateJobId(formattedData);
              formattedData.id = jobId;

              const job = await transcodeTrackQueue.add(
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
            body: TrackTranscodeBody,
          },
        )
        .post(
          "/transcode/track/minimal",
          async ({ body, set, headers, request }) => {
            try {
              if (!body) {
                set.status = 400;
                return {
                  error: "missing body",
                };
              }
              // query track data
              const partialData = await getTrackForDownloadQuery(body.trackId);

              const formattedData: TrackTranscodeJob = {
                type: "track",
                trackId: body.trackId,
                audioTxId: partialData.audioTxId,
                audioIpfsHash: partialData.audioIpfsHash,
                artworkTxId: partialData.artworkTxId,
                metadata: partialData.metadata,
                inputFormat: partialData.inputFormat,
                outputFormat: body.outputFormat,
                mp3Bitrate: body.mp3Bitrate,
                mp4Codec: body.mp4Codec,
                // @todo : remove these
                id: "",
                status: "pending",
                retries: 0,
              };

              // generate job Id and validate
              const checkResult =
                await checkIfTranscodedTrackIsAvailable(formattedData);
              console.log("checkResult", checkResult);

              // if it exists and doesn't need an update, return the file URL
              if (checkResult.exists && !checkResult.needsUpdate) {
                const fileURL = await fetchSharedFileURLFromMinio(
                  `${checkResult.path}/archive.zip`,
                );
                console.log("fileURL", fileURL);
                set.status = 200;
                return {
                  url: fileURL,
                };
              }

              const jobId = generateJobId(formattedData);
              formattedData.id = jobId;

              const job = await transcodeTrackQueue.add(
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
            body: TrackTranscodeMinimalBody,
          },
        ),
  );
