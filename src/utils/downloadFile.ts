import { Readable } from "node:stream";
import { fetchWithRetry } from "../../lib/utils/fetchWithRetry";
import { MINIO_TEMP_BUCKET } from "../config/minio-client";
import { ARWEAVE_GATEWAY, ARWEAVE_GATEWAY_MUTABLE } from "../constants/arweave";
import { FILEBASE_GATEWAY } from "../constants/filebase";
import type {
  AlbumTranscodeJob,
  InputFormatAudio,
  InputFormatImage,
  TrackTranscodeJob,
} from "../types/types";
import { getMinioTempPathForDownload } from "./formatPaths";
import {
  checkIfFileExistisInMinioTempWithStats,
  checkIfFileExistsInMinioWithStats,
} from "./minioFetchers";
import { saveToMinioTemp } from "./minioMutators";

interface DownloadResult {
  tempPath: string;
  fileSize: number;
  trackOrReleaseId: string;
  contentType?: string;
}

export interface AlbumDownloadResult {
  trackFiles: DownloadResult[];
  imageFile: DownloadResult;
}

const checkTempFileExists = async (
  trackOrReleaseId: string,
  txIdOrHash: string,
  format: InputFormatAudio | InputFormatImage,
): Promise<DownloadResult | null> => {
  const tempPath = getMinioTempPathForDownload(
    trackOrReleaseId,
    txIdOrHash,
    format,
  );
  try {
    const stats = await checkIfFileExistisInMinioTempWithStats(tempPath);
    if (stats) {
      return {
        tempPath,
        fileSize: stats.size,
        contentType: stats.metaData?.["content-type"],
        trackOrReleaseId: trackOrReleaseId,
      };
    }
  } catch (error) {
    console.error(error);
  }
  return null;
};

export const downloadArweaveOrFilebaseFile = async (
  txIdOrIpfsHash: string,
  trackOrReleaseId: string,
  type: "image" | "audio",
  inputFormat: InputFormatAudio | InputFormatImage,
  baseUrl = ARWEAVE_GATEWAY,
): Promise<DownloadResult> => {
  try {
    const santizedTxIdOrIpfsHash = txIdOrIpfsHash
      .replace("ar://", "")
      .replace("ipfs://", "");

    // check if file already exists in MinIO temp bucket
    const existingFile = await checkTempFileExists(
      trackOrReleaseId,
      santizedTxIdOrIpfsHash,
      inputFormat,
    );

    if (existingFile) {
      console.log(
        "reusing existing temp file for txId",
        santizedTxIdOrIpfsHash,
      );
      return existingFile;
    }

    const tempPath = getMinioTempPathForDownload(
      trackOrReleaseId,
      santizedTxIdOrIpfsHash,
      inputFormat,
    );
    // fetch file from arweave gateway
    const response = await fetchWithRetry(
      `${baseUrl}${santizedTxIdOrIpfsHash}`,
      {
        method: "GET",
        redirect: "follow",
      },
    );

    console.log("response", response);

    if (!response.ok) {
      throw new Error(
        `Failed to fetch file from Arweave: ${response.statusText}`,
      );
    }

    if (!response.body) {
      throw new Error("Response body is empty");
    }

    // save file to MinIO
    const res = await saveToMinioTemp(
      MINIO_TEMP_BUCKET,
      tempPath,
      response.body,
      Number.parseInt(response.headers.get("content-length") || "0"),
      response.headers.get("content-type") || "",
      santizedTxIdOrIpfsHash,
      trackOrReleaseId,
    );

    return {
      tempPath,
      fileSize: Number.parseInt(response.headers.get("content-length") || "0"),
      contentType: response.headers.get("content-type") || undefined,
      trackOrReleaseId,
    };
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to download from Arweave: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export const downloadTrackFiles = async (
  job: TrackTranscodeJob,
): Promise<{
  audioFile: DownloadResult;
  imageFile: DownloadResult;
}> => {
  const id = job.audioTxId || job.audioIpfsHash;
  if (!id)
    throw new Error(
      "must include ipfs_hash_audio or arweave_tx_id_lossless_audio",
    );
  const [audioFile, imageFile] = await Promise.all([
    downloadArweaveOrFilebaseFile(
      id,
      job.trackId,
      "audio",
      job.inputFormat,
      job.audioTxId ? ARWEAVE_GATEWAY : FILEBASE_GATEWAY,
    ),
    // @note : we're assuming the artwork is a jpg
    downloadArweaveOrFilebaseFile(job.artworkTxId, job.trackId, "image", "jpg"),
  ]);

  return {
    audioFile,
    imageFile,
  };
};

export const downloadAlbumFiles = async (
  job: AlbumTranscodeJob,
): Promise<{
  trackFiles: DownloadResult[];
  imageFile: DownloadResult;
}> => {
  const downloadPromises = job.tracks.map((track) => {
    const id = track.audioTxId || track.audioIpfsHash;
    if (!id) {
      throw new Error("need arweave tx or ipfs hash");
    }
    return downloadArweaveOrFilebaseFile(
      id,
      track.trackId,
      "audio",
      track.inputFormat,
      track.audioTxId ? ARWEAVE_GATEWAY : FILEBASE_GATEWAY,
    );
  });

  // @note : we're assuming the artwork is a jpg
  const artworkPromise = downloadArweaveOrFilebaseFile(
    job.artworkTxId,
    job.releaseId,
    "image",
    "jpg",
  );

  const [trackFiles, artworkFile] = await Promise.all([
    Promise.all(downloadPromises),
    artworkPromise,
  ]);

  return {
    trackFiles,
    imageFile: artworkFile,
  };
};

export const downloadAlbumFilesSequential = async (
  job: AlbumTranscodeJob,
): Promise<AlbumDownloadResult> => {
  const trackFiles: DownloadResult[] = [];
  for (const track of job.tracks) {
    const id = track.audioTxId || track.audioIpfsHash;
    if (!id) {
      throw new Error("need arweave tx or ipfs hash");
    }
    const file = await downloadArweaveOrFilebaseFile(
      id,
      track.trackId,
      "audio",
      track.inputFormat,
      track.audioTxId ? ARWEAVE_GATEWAY : FILEBASE_GATEWAY,
    );
    trackFiles.push(file);
  }

  // @note : we're assuming the artwork is a jpg
  const imageFile = await downloadArweaveOrFilebaseFile(
    job.artworkTxId,
    job.releaseId,
    "image",
    "jpg",
  );

  return {
    trackFiles,
    imageFile,
  };
};
