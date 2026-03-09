import { createHash } from "node:crypto";
import type { AlbumTranscodeJob, TrackTranscodeJob } from "../types/types";

export const generateJobId = (
  job: TrackTranscodeJob | AlbumTranscodeJob,
): string => {
  const parts: string[] = [job.type, job.outputFormat, job.inputFormat];

  // add quality settings if present
  if (job.mp3Bitrate) {
    parts.push(`mp3-${job.mp3Bitrate}`);
  }

  if (job.mp4Codec) {
    parts.push(`mp4-${job.mp4Codec}`);
  }

  // add content identifiers based on job type
  if (job.type === "track") {
    const audioId = job.audioTxId || job.audioIpfsHash || "no-audio-id";
    parts.push(job.trackId, audioId, job.artworkTxId);
  } else {
    // for albums include all track ids and audio identifiers
    parts.push(
      job.releaseId,
      job.artworkTxId,
      ...job.tracks.map((track) => {
        const audioId = track.audioTxId || track.audioIpfsHash || "no-audio-id";
        return `${track.trackId}-${audioId}`;
      }),
    );
  }

  // create deterministic hash of all parts
  const hash = createHash("sha256").update(parts.join("::")).digest("hex");

  // use first 12 characters for shorter ID
  return hash.slice(0, 12);
};
