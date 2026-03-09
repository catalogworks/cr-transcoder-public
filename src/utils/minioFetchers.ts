import { Readable } from "node:stream";
import type { BucketItemStat } from "minio";
import {
  MINIO_BUCKET,
  MINIO_TEMP_BUCKET,
  minioPublicClient,
} from "../config/minio-client";
import { minioClient } from "../config/minio-client";
import { readableToReadableStream, streamToBuffer } from "./stream";

export const constructMinioObjectKey = (
  jobId: string,
  format: string,
  fileExtension: string,
  root: `tracks` | `albums`,
  albumId?: string,
) => {
  return `${root}/${albumId ? albumId : jobId}/${format}/${jobId}${fileExtension}`;
};

export async function checkIfFileExistsInMinio(path: string): Promise<boolean> {
  try {
    await minioClient.statObject(MINIO_BUCKET, path);
    return true;
  } catch (error) {
    const notFoundError = error as { code: string };
    if (notFoundError.code === "NotFound") {
      return false;
    }
    throw error;
  }
}

export async function checkIfFileExistsInMinioWithStats(
  path: string,
): Promise<BucketItemStat | null> {
  try {
    const stats = await minioClient.statObject(MINIO_BUCKET, path);
    return stats;
  } catch (error) {
    const notFoundError = error as { code: string };
    if (notFoundError.code === "NotFound") {
      return null;
    }
    throw error;
  }
}

export async function checkIfFileExistisInMinioTempWithStats(
  path: string,
): Promise<BucketItemStat | null> {
  try {
    const stats = await minioClient.statObject(MINIO_TEMP_BUCKET, path);
    return stats;
  } catch (error) {
    const notFoundError = error as { code: string };
    if (notFoundError.code === "NotFound") {
      return null;
    }
    throw error;
  }
}

export async function fetchFileURLFromMinio(path: string): Promise<string> {
  return minioClient.presignedGetObject(MINIO_BUCKET, path, 60 * 60 * 24 * 7);
}

export async function fetchSharedFileURLFromMinio(
  path: string,
): Promise<string> {
  const cleanURL = minioPublicClient.presignedUrl(
    "GET",
    MINIO_BUCKET,
    path,
    60 * 60 * 24 * 7,
  );
  return cleanURL;
}

export async function fetchAllSharedAlbumFileURLsFromMinio(
  albumPathId: string,
  trackIds: string[],
  format: string,
  fileExtension: string,
): Promise<string[]> {
  const urls = await Promise.all(
    trackIds.map((trackId) =>
      fetchSharedFileURLFromMinio(
        constructMinioObjectKey(
          trackId,
          format,
          fileExtension,
          "albums",
          albumPathId,
        ),
      ),
    ),
  );
  return urls;
}

export async function fetchMinioTempStream(tempPath: string) {
  try {
    return await minioClient.getObject(MINIO_TEMP_BUCKET, tempPath);
  } catch (error) {
    throw new Error(
      `Failed to download from Minio: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
}

export async function fetchMinioTempStreamAsReadableStream(tempPath: string) {
  try {
    const readable = await fetchMinioTempStream(tempPath);
    // @note : EXPERIMENTAL, otherwise use readableToDirectReadableStream
    const readableStream = Readable.toWeb(readable);
    return readableStream;
  } catch (error) {
    throw new Error(
      `Failed to download from Minio: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
}

export async function fetchMinioTempStreamAsBuffer(tempPath: string) {
  try {
    const readable = await fetchMinioTempStream(tempPath);
    const buffer = await streamToBuffer(readable);
    return buffer;
  } catch (error) {
    throw new Error(
      `Failed to download from Minio: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
}

export async function listObjectsInMinioPath(
  bucket: string,
  prefix: string,
): Promise<Array<{ name: string; size: number }>> {
  const objects: Array<{ name: string; size: number }> = [];

  const stream = minioClient.listObjects(bucket, prefix, true);

  return new Promise((resolve, reject) => {
    stream.on("data", (obj: { name: string; size: number }) => {
      if (obj.name.startsWith(prefix)) {
        objects.push({ name: obj.name, size: obj.size });
      }
    });
    stream.on("error", reject);
    stream.on("end", () => resolve(objects));
  });
}
