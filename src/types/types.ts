export type InputFormatAudio = "wav" | "flac" | "aiff";
export type OutputFormatAudio = "mp3" | "mp4" | "aiff" | "flac" | "wav" | "ogg";
export type MP3Bitrate = 192 | 320;
export type MP4Codec = "aac" | "alac";
export type InputFormatImage = "jpg" | "png";
export type OutputFormatImage = InputFormatImage;

export interface BaseTranscodeJob {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  retries: number;
  error?: string;
  inputFormat: InputFormatAudio;
  outputFormat: OutputFormatAudio;
  mp3Bitrate?: MP3Bitrate;
  mp4Codec?: MP4Codec;
}

export interface TrackTranscodeJob extends BaseTranscodeJob {
  type: "track";
  trackId: string; // UUID
  audioTxId?: string; // arweave id
  audioIpfsHash?: string; // ipfs hash of audio
  artworkTxId: string;
  metadata: Record<string, string>;
}

export interface AlbumTrackInfo {
  trackId: string;
  audioTxId?: string;
  audioIpfsHash?: string;
  metadata: Record<string, string>;
  inputFormat: InputFormatAudio;
}

export interface AlbumTranscodeJob extends BaseTranscodeJob {
  type: "album";
  releaseId: string;
  artworkTxId: string;
  metadata: Record<string, string>;
  tracks: AlbumTrackInfo[];
}

export type TranscodeJob = TrackTranscodeJob | AlbumTranscodeJob;

export interface TrackValidationResult {
  exists: boolean;
  path: string;
  trackId: string;
  lastModified?: Date;
  needsUpdate: boolean;
}
export interface AlbumValidationResult {
  isComplete: boolean;
  tracks: TrackValidationResult[];
  needsUpdate: boolean;
  missingTracks: string[];
  existingTracks: string[];
}

export type JobType =
  | "transcodeTrack"
  | "transcodeAlbum"
  | "albumChunk"
  | "albumCoordinator";

export interface AlbumChunkJob {
  type: "albumChunk";
  parentJobId: string;
  releaseId: string;
  artworkTxId: string;
  albumMetadata: Record<string, string>;
  outputFormat: AlbumTranscodeJob["outputFormat"];
  mp3Bitrate?: AlbumTranscodeJob["mp3Bitrate"];
  mp4Codec?: AlbumTranscodeJob["mp4Codec"];
  chunkIndex: number;
  totalChunks: number;
  tracks: AlbumTrackInfo[];
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  retries: number;
  error?: string;
}

export interface AlbumCoordinatorJob {
  type: "albumCoordinator";
  originalJobId: string;
  releaseId: string;
  artworkTxId: string;
  metadata: Record<string, string>;
  outputFormat: AlbumTranscodeJob["outputFormat"];
  mp3Bitrate?: AlbumTranscodeJob["mp3Bitrate"];
  mp4Codec?: AlbumTranscodeJob["mp4Codec"];
  totalChunks: number;
  chunkJobIds: string[];
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  retries: number;
  error?: string;
}
