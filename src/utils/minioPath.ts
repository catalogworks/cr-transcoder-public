import { MINIO_BUCKET, MINIO_TEMP_BUCKET } from "../config/minio-client";
import type { AlbumTranscodeJob, TrackTranscodeJob } from "../types/types";
import { getFileExtensionAudio } from "./fileUtils";

export function getMinioTrackPath(job: TrackTranscodeJob): string {
  return `${MINIO_BUCKET}/tracks/${job.trackId}/${job.outputFormat}/${job.mp3Bitrate || job.mp4Codec || "default"}`;
}

export function getMinioAlbumPath(job: AlbumTranscodeJob): string {
  return `${MINIO_BUCKET}/releases/${job.releaseId}/${job.outputFormat}/${job.mp3Bitrate || job.mp4Codec || "default"}`;
}

export function getMinioAlbumTrackPath(
  job: AlbumTranscodeJob,
  trackId: string,
  metadata: { artist: string; title: string },
): string {
  const extension = getFileExtensionAudio(job.outputFormat);
  return `${getMinioAlbumPath(job)}/${metadata.artist} - ${metadata.title}${extension}`;
}

export function getMinioTrackZipPath(job: TrackTranscodeJob): string {
  return `${getMinioTrackPath(job)}/archive.zip`;
}

export function getMinioAlbumZipPath(job: AlbumTranscodeJob): string {
  return `${getMinioAlbumPath(job)}/archive.zip`;
}

export function getMinioTempPath(jobId: string): string {
  return `${MINIO_TEMP_BUCKET}/${jobId}`;
}
