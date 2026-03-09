import { MINIO_TEMP_BUCKET } from "../config/minio-client";
import type {
  InputFormatAudio,
  InputFormatImage,
  MP3Bitrate,
  MP4Codec,
  OutputFormatAudio,
} from "../types/types";
import { getFileExtensionFromInputFormat } from "./fileUtils";

export const getMinioPathForTrack = (
  trackId: string,
  outputFormat: OutputFormatAudio,
  mp3Bitrate?: MP3Bitrate,
  mp4Codec?: MP4Codec,
): string => {
  let path = `tracks/${trackId}/`;

  switch (outputFormat) {
    case "wav":
      path += "wav";
      break;
    case "flac":
      path += "flac";
      break;
    case "aiff":
      path += "aiff";
      break;
    case "mp3":
      path += `mp3/${mp3Bitrate}`;
      break;
    case "mp4":
      path += `mp4/${mp4Codec}`;
      break;
    case "ogg":
      path += "ogg";
      break;
    default:
      throw new Error(`Unsupported format: ${outputFormat}`);
  }

  return `${path}/`;
};

export const getMinioPathForAlbum = (
  albumId: string,
  outputFormat: OutputFormatAudio,
  mp3Bitrate?: MP3Bitrate,
  mp4Codec?: MP4Codec,
): string => {
  let path = `albums/${albumId}/`;

  switch (outputFormat) {
    case "wav":
      path += "wav";
      break;
    case "flac":
      path += "flac";
      break;
    case "aiff":
      path += "aiff";
      break;
    case "mp3":
      path += `mp3/${mp3Bitrate}`;
      break;
    case "mp4":
      path += `mp4/${mp4Codec}`;
      break;
    case "ogg":
      path += "ogg";
      break;
    default:
      throw new Error(`Unsupported format: ${outputFormat}`);
  }

  return `${path}/`;
};

export const getMinioTempPathForDownload = (
  trackOrReleaseId: string,
  txId: string,
  inputFormat: InputFormatAudio | InputFormatImage,
): string => {
  const extension = getFileExtensionFromInputFormat(inputFormat);
  return `${trackOrReleaseId}/${txId}${extension}`;
};
