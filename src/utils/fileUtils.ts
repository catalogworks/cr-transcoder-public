import fs from "node:fs";
import { readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { TMP_DIR } from "../config/tmpdir.ts";
import type {
  InputFormatAudio,
  InputFormatImage,
  MP3Bitrate,
  MP4Codec,
  OutputFormatAudio,
  OutputFormatImage,
} from "../types/types.ts";

const publicPath = TMP_DIR;

export const getFilesInTmpPath = async () => {
  try {
    const files = await readdir(publicPath);
    return files;
  } catch (error) {
    console.log(error);
    throw new Error(
      `failed to get files in tmp path: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export const removeFileFromTmpPath = async (fileName: string) => {
  try {
    await unlink(`${publicPath}/${fileName}`);
  } catch (error) {
    console.log(error);
    throw new Error(
      `failed to remove file from tmp path: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export function getFileExtensionAudio(
  format: InputFormatAudio | OutputFormatAudio,
): string {
  switch (format) {
    case "wav":
      return ".wav";
    case "flac":
      return ".flac";
    case "aiff":
      return ".aiff";
    case "mp3":
      return ".mp3";
    case "mp4":
      return ".m4a"; // Using .m4a for audio-only MP4
    case "ogg":
      return ".ogg";
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

export function getInputFormatFromMime(mime: string): InputFormatAudio {
  switch (mime) {
    case "audio/wav":
      return "wav";
    case "audio/x-wav":
      return "wav";
    case "audio/flac":
      return "flac";
    case "audio/x-flac":
      return "flac";
    case "audio/aiff":
      return "aiff";
    case "audio/x-aiff":
      return "aiff";
    default:
      throw new Error(`Unsupported mime type: ${mime}`);
  }
}

export function getOutputFormatMimeType(
  format: OutputFormatAudio | OutputFormatImage,
): string {
  switch (format) {
    case "wav":
      return "audio/wav";
    case "flac":
      return "audio/flac";
    case "aiff":
      return "audio/aiff";
    case "mp3":
      return "audio/mpeg";
    case "mp4":
      return "audio/mp4";
    case "ogg":
      return "audio/ogg";
    case "png":
      return "image/png";
    case "jpg":
      return "image/jpeg";
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

export function getImageFormatFromMime(mime: string): OutputFormatImage {
  switch (mime) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    default:
      return "jpg";
  }
}

export function getFileExtensionImage(
  format: InputFormatImage | OutputFormatImage,
): string {
  switch (format) {
    case "png":
      return ".png";
    case "jpg":
      return ".jpg";
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

export function getFileExtensionFromInputFormat(
  format: InputFormatImage | InputFormatAudio,
): string {
  if (format === "png" || format === "jpg") {
    return getFileExtensionImage(format);
  }
  return getFileExtensionAudio(format);
}

export const getFormattedFilename = (
  originalPath: string,
  metadata?: { artist?: string; title?: string },
): string => {
  if (!metadata?.artist || !metadata?.title) {
    return path.basename(originalPath);
  }
  const ext = path.extname(originalPath);
  return `${metadata.artist} - ${metadata.title}${ext}`;
};
