import { join, resolve } from "node:path";
import { PassThrough, Readable } from "node:stream";
import type { Readable as ReadableStream2 } from "node:stream";
import archiver from "archiver";
import { S3Client } from "bun";
import { AsyncZipDeflate, Zip, ZipPassThrough } from "fflate";
import { MINIO_CONFIG, minioClient } from "../config/minio-client";
import { listObjectsInMinioPath } from "./minioFetchers";

// bun S3 client for minio
const bunS3Client = new S3Client({
  accessKeyId: MINIO_CONFIG.MINIO_ACCESS_KEY,
  secretAccessKey: MINIO_CONFIG.MINIO_SECRET_KEY,
  endpoint: `http://${MINIO_CONFIG.MINIO_ENDPOINT}:${MINIO_CONFIG.MINIO_PORT}`,
  bucket: MINIO_CONFIG.MINIO_BUCKET,
});

// Saves a file via a ReadableStream to MinIO temp bucket
export const saveToMinioTemp = async (
  bucket: string,
  path: string,
  fileStream: ReadableStream<Uint8Array>,
  fileSize: number,
  mimeType: string,
  txId: string,
  jobId: string,
) => {
  try {
    const stream = Readable.fromWeb(fileStream);
    const res = await minioClient.putObject(bucket, path, stream, undefined, {
      "Content-Type": mimeType,
      "X-Amz-Meta-TxId": txId,
      "X-Amz-Meta-JobId": jobId,
    });

    return res;
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to save to MinIO: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
};

// Saves a file via a ReadableStream to a MinIO bucket
export const saveToMinioReadableStream = async (
  bucket: string,
  path: string,
  fileStream: ReadableStream<Uint8Array>,
  fileSize: number,
  mimeType: string,
  txId: string,
  jobId: string,
) => {
  try {
    const stream = Readable.fromWeb(fileStream);
    const res = await minioClient.putObject(bucket, path, stream, undefined, {
      "Content-Type": mimeType,
      "X-Amz-Meta-TxId": txId,
      "X-Amz-Meta-JobId": jobId,
    });

    return res;
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to save to MinIO: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
};

// Moves an object from one bucket to another
export const moveMinioObject = async (
  sourceBucket: string,
  sourcePath: string,
  destinationBucket: string,
  destinationPath: string,
): Promise<void> => {
  try {
    // copy object
    const copyConditions = {
      metadataDirective: "COPY",
    };
    await minioClient.copyObject(
      destinationBucket,
      destinationPath,
      `${sourceBucket}/${sourcePath}`,
    );

    // remove object
    await minioClient.removeObject(sourceBucket, sourcePath);
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to move object in MinIO: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export const copyMinioObject = async (
  sourceBucket: string,
  sourcePath: string,
  destinationBucket: string,
  destinationPath: string,
): Promise<void> => {
  try {
    // copy object
    await minioClient.copyObject(
      destinationBucket,
      destinationPath,
      `${sourceBucket}/${sourcePath}`,
    );
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to copy object in MinIO: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};

export interface ZipOptions {
  sourceBucket: string;
  sourcePath: string;
  destBucket: string;
  destPath: string;
  filePrefix?: string; // Optional prefix to remove from zip file paths
}

function logFileHeader(data: Uint8Array, filename: string) {
  // Log first 16 bytes to check format headers
  const header = Buffer.from(data.slice(0, 16));
  console.log(`File header for ${filename}:`, {
    hex: header.toString("hex"),
    ascii: header.toString("ascii").replace(/[^\x20-\x7E]/g, "."),
    size: data.length,
  });
}

async function verifyFileFormat(buffer: Uint8Array, filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase();
  const header = buffer.slice(0, 4);

  // Check known audio format headers
  if (ext === "aiff") {
    const signature = Buffer.from(header).toString("ascii");
    if (signature !== "FORM") {
      console.warn(`Invalid AIFF header for ${filename}: ${signature}`);
    }
  } else if (ext === "m4a") {
    const signature = Buffer.from(header).toString("ascii");
    if (!["ftyp", "mdat"].includes(signature)) {
      console.warn(`Invalid M4A header for ${filename}: ${signature}`);
    }
  }
  // Add more format verifications as needed
}

// Creates a zip archive using archiver with pure streaming to MinIO
export async function createMinioZipArchiveWithArchiver(
  options: ZipOptions,
): Promise<void> {
  const { sourceBucket, sourcePath, destBucket, destPath } = options;

  console.log(
    `Creating streaming ZIP archive from ${sourceBucket}/${sourcePath} to ${destBucket}/${destPath}`,
  );

  try {
    const objects = await listObjectsInMinioPath(sourceBucket, sourcePath);
    console.log(`Found ${objects.length} objects to archive`);

    const totalSize = objects.reduce((sum, obj) => sum + obj.size, 0);
    const totalSizeGB = totalSize / (1024 * 1024 * 1024);
    console.log(`Total uncompressed size: ${totalSizeGB.toFixed(2)}GB`);

    // Create archiver stream for ZIP
    const archiveStream = archiver("zip", {
      zlib: { level: 1, chunkSize: 8 * 1024 },
      forceLocalTime: true,
      forceZip64: objects.length > 65535 || totalSize > 4294967295,
    });

    archiveStream.on("error", (err) => {
      console.error("Archiver error:", err);
      throw new Error(
        `Archiver failed: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    });

    // Create PassThrough stream
    const passThrough = new PassThrough();

    // Create upload task with PassThrough as body
    console.log("Starting ZIP upload to MinIO...");

    // For very large albums, use a more conservative approach
    if (totalSizeGB > 2) {
      console.log("Large album detected, using conservative memory approach");
      throw new Error(
        "Album too large for direct ZIP streaming, falling back to alternative archive format",
      );
    }

    // Estimate ZIP size (uncompressed size + ~20% overhead for ZIP headers and minimal compression)
    const estimatedZipSize = Math.floor(totalSize * 1.2);
    console.log(
      `Estimated ZIP size: ${Math.round(estimatedZipSize / 1024 / 1024)}MB`,
    );

    // Use streaming upload with estimated size to prevent MinIO buffering
    const uploadPromise = minioClient
      .putObject(
        destBucket,
        destPath,
        passThrough,
        estimatedZipSize, // Provide estimated size to prevent buffering
        {
          "Content-Type": "application/zip",
        },
      )
      .catch((error) => {
        console.error("MinIO upload failed:", error);
        throw new Error(
          `MinIO upload failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      });

    // Pipe archive stream into PassThrough
    archiveStream.pipe(passThrough);

    // Add all files to archive
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const zipPath = obj.name.slice(sourcePath.length).replace(/^\/+/, "");

      // console.log(
      //   `Adding ${i + 1}/${objects.length}: ${zipPath} (${Math.round(obj.size / 1024 / 1024)}MB)`,
      // );

      // Get file stream from MinIO and append to archive
      const fileStream = await minioClient.getObject(sourceBucket, obj.name);
      archiveStream.append(fileStream, {
        name: zipPath,
        date: new Date(),
      });
    }

    // Finalize the archive stream (this signals no more files will be added)
    console.log("Finalizing ZIP archive...");
    await archiveStream.finalize();

    // Wait for upload to complete
    await uploadPromise;

    console.log("✓ Pure streaming ZIP archive created successfully");
  } catch (error) {
    console.error("Streaming ZIP archive creation failed:", error);
    throw new Error(
      `Failed to create streaming ZIP archive: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

// Intelligent zip creation that chooses the best method based on file count and size
export async function createMinioZipArchiveIntelligent(
  options: ZipOptions,
): Promise<void> {
  const { sourceBucket, sourcePath } = options;

  try {
    // Get list of objects to analyze
    const objects = await listObjectsInMinioPath(sourceBucket, sourcePath);
    const totalSize = objects.reduce((sum, obj) => sum + obj.size, 0);
    const totalSizeMB = totalSize / (1024 * 1024);
    const maxFileSize = Math.max(...objects.map((obj) => obj.size));

    console.log(
      `Analyzing zip requirements: ${objects.length} files, ${Math.round(totalSizeMB)}MB total, max file: ${Math.round(maxFileSize / 1024 / 1024)}MB`,
    );

    // Use Bun S3 API for large albums to avoid MinIO memory issues
    if (objects.length > 50 || totalSizeMB > 2000) {
      console.log(
        "Using Bun S3 API for very large album (true streaming with multipart upload)",
      );
      await createMinioZipArchiveWithBunS3(options);
    } else {
      console.log("Using archiver for smaller album");
      await createMinioZipArchiveWithArchiver(options);
    }
  } catch (error) {
    console.error("Archive creation failed:", error);

    // Fallback to simple archive
    console.log("Falling back to simple archive due to failure");
    try {
      await createMinioSimpleArchive(options);
    } catch (fallbackError) {
      console.error("Fallback archive creation also failed:", fallbackError);
      throw new Error(
        `All archive creation methods failed. Original error: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }
}

// Make the intelligent version the default export
export { createMinioZipArchiveIntelligent as createMinioZipArchiveOptimized };

// Emergency fallback: Simple tar-like archive when zip is problematic
export async function createMinioSimpleArchive(
  options: ZipOptions,
): Promise<void> {
  const { sourceBucket, sourcePath, destBucket, destPath } = options;

  console.log(
    "Creating simple archive (non-zip) due to memory constraints or ZIP format limits",
  );

  try {
    const objects = await listObjectsInMinioPath(sourceBucket, sourcePath);
    const archiveStream = new PassThrough();

    // Change extension to indicate it's not a standard zip
    const archivePath = destPath.replace(".zip", ".archive");

    const uploadPromise = minioClient.putObject(
      destBucket,
      archivePath,
      archiveStream,
      undefined,
      {
        "Content-Type": "application/octet-stream",
        "X-Archive-Format": "simple-concatenated",
        "X-File-Count": objects.length.toString(),
      },
    );

    console.log(`Creating simple archive with ${objects.length} files`);

    // Write archive header with metadata
    const headerInfo = {
      format: "simple-archive-v1",
      fileCount: objects.length,
      created: new Date().toISOString(),
    };
    const headerJson = JSON.stringify(headerInfo);
    const headerBuffer = Buffer.from(headerJson, "utf8");

    // Write header length + header
    const headerLengthBuffer = Buffer.alloc(4);
    headerLengthBuffer.writeUInt32LE(headerBuffer.length, 0);
    archiveStream.write(headerLengthBuffer);
    archiveStream.write(headerBuffer);

    // Process files one by one with memory monitoring
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const fileName = obj.name.slice(sourcePath.length).replace(/^\/+/, "");

      console.log(
        `Archiving ${i + 1}/${objects.length}: ${fileName} (${Math.round(obj.size / 1024 / 1024)}MB)`,
      );

      // // Monitor memory before each file
      // const memBefore = process.memoryUsage();
      // if (memBefore.heapUsed > 500 * 1024 * 1024) {
      //   // 500MB threshold for simple archive
      //   console.warn(
      //     `High memory usage: ${Math.round(memBefore.heapUsed / 1024 / 1024)}MB`,
      //   );
      //   if (global.gc) {
      //     console.log("Forcing garbage collection...");
      //     global.gc();
      //   }
      // }

      try {
        // Write file entry header: filename length + filename + file size
        const fileNameBuffer = Buffer.from(fileName, "utf8");
        const fileHeader = Buffer.alloc(8);
        fileHeader.writeUInt32LE(fileNameBuffer.length, 0);

        // Handle large files by splitting size into two 32-bit values if needed
        if (obj.size > 0xffffffff) {
          // For very large files, we'll write size as 0xFFFFFFFF and handle specially
          fileHeader.writeUInt32LE(0xffffffff, 4);
          console.warn(
            `File ${fileName} is very large (${obj.size} bytes), may need special handling`,
          );
        } else {
          fileHeader.writeUInt32LE(obj.size, 4);
        }

        archiveStream.write(fileHeader);
        archiveStream.write(fileNameBuffer);

        // Stream file content directly
        const fileStream = await minioClient.getObject(sourceBucket, obj.name);

        await new Promise<void>((resolve, reject) => {
          let bytesStreamed = 0;

          fileStream.on("data", (chunk: Buffer) => {
            archiveStream.write(chunk);
            bytesStreamed += chunk.length;

            // // Log progress for large files
            // if (bytesStreamed % (50 * 1024 * 1024) === 0) {
            //   // Every 50MB
            //   console.log(
            //     `  ${fileName}: ${Math.round(bytesStreamed / 1024 / 1024)}MB / ${Math.round(obj.size / 1024 / 1024)}MB`,
            //   );
            // }
          });

          fileStream.on("end", () => {
            console.log(`  ✓ Completed ${fileName} (${bytesStreamed} bytes)`);

            // Small delay to allow memory cleanup
            setTimeout(resolve, 5);
          });

          fileStream.on("error", reject);
        });
      } catch (fileError) {
        console.error(`Failed to archive file ${fileName}:`, fileError);
        throw fileError;
      }

      // Log memory after each file
      const memAfter = process.memoryUsage();
      if (i % 10 === 0 || memAfter.heapUsed > 400 * 1024 * 1024) {
        console.log(
          `  Memory after ${fileName}: ${Math.round(memAfter.heapUsed / 1024 / 1024)}MB heap`,
        );
      }
    }

    archiveStream.end();
    await uploadPromise;

    console.log(`✓ Simple archive created successfully: ${archivePath}`);
    console.log(
      `Archive contains ${objects.length} files and can be extracted with custom tools`,
    );
  } catch (error) {
    console.error("Simple archive creation failed:", error);
    throw new Error(
      `Failed to create simple archive: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

// Creates a zip archive using Bun's S3 API with proper streaming and multipart upload
export async function createMinioZipArchiveWithBunS3(
  options: ZipOptions,
): Promise<void> {
  const { sourceBucket, sourcePath, destBucket, destPath } = options;

  console.log(
    `Creating streaming ZIP archive using Bun S3 from ${sourceBucket}/${sourcePath} to ${destBucket}/${destPath}`,
  );

  try {
    const objects = await listObjectsInMinioPath(sourceBucket, sourcePath);
    console.log(`Found ${objects.length} objects to archive`);

    const totalSize = objects.reduce((sum, obj) => sum + obj.size, 0);
    const totalSizeGB = totalSize / (1024 * 1024 * 1024);
    console.log(`Total uncompressed size: ${totalSizeGB.toFixed(2)}GB`);

    // sreate archiver stream for ZIP64
    const archiveStream = archiver("zip", {
      zlib: { level: 1, chunkSize: 8 * 1024 },
      forceLocalTime: true,
      forceZip64: objects.length > 65535 || totalSize > 4294967295,
    });

    archiveStream.on("error", (err) => {
      console.error("archiver error:", err);
      throw new Error(
        `Archiver failed: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    });

    // Create a dynamic S3 client for the destination bucket if it differs from default
    const s3Client =
      destBucket === MINIO_CONFIG.MINIO_BUCKET
        ? bunS3Client
        : new S3Client({
            accessKeyId: MINIO_CONFIG.MINIO_ACCESS_KEY,
            secretAccessKey: MINIO_CONFIG.MINIO_SECRET_KEY,
            endpoint: `http://${MINIO_CONFIG.MINIO_ENDPOINT}:${MINIO_CONFIG.MINIO_PORT}`,
            bucket: destBucket,
          });

    // Get the S3 file reference
    const s3File = s3Client.file(destPath);

    // Create a writer for streaming multipart upload
    const writer = s3File.writer({
      type: "application/zip",
      retry: 3,
      queueSize: 15,
      partSize: 128 * 1024 * 1024, // 128MB parts for large files
    });

    console.log("starting streaming upload to minio using bun S3...");

    // Track upload progress
    let totalBytesUploaded = 0;
    let chunkCount = 0;

    // Start the upload by processing archive chunks
    const uploadPromise = new Promise<void>((resolve, reject) => {
      archiveStream.on("data", (chunk) => {
        try {
          writer.write(chunk);
          totalBytesUploaded += chunk.length;
          chunkCount++;

          // // Log progress every 100 chunks
          // if (chunkCount % 100 === 0) {
          //   console.log(
          //     `Uploaded ${Math.round(totalBytesUploaded / 1024 / 1024)}MB in ${chunkCount} chunks`,
          //   );
          // }
        } catch (error) {
          reject(error);
        }
      });

      archiveStream.on("finish", async () => {
        try {
          await writer.end();
          console.log(
            `Total uploaded: ${Math.round(totalBytesUploaded / 1024 / 1024)}MB`,
          );
          resolve();
        } catch (error) {
          reject(error);
        }
      });

      archiveStream.on("error", (error) => {
        reject(error);
      });

      archiveStream.on("close", () => {
        console.log("archive stream closed");
      });
    });

    // Add all files to archive
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const zipPath = obj.name.slice(sourcePath.length).replace(/^\/+/, "");

      // console.log(
      //   `Adding ${i + 1}/${objects.length}: ${zipPath} (${Math.round(obj.size / 1024 / 1024)}MB)`,
      // );

      // Get file stream from MinIO and append to archive
      const fileStream = await minioClient.getObject(sourceBucket, obj.name);
      archiveStream.append(fileStream, {
        name: zipPath,
        date: new Date(),
      });
    }

    // finalize the archive stream (signals no more files will be added)
    console.log("Finalizing ZIP archive...");
    await archiveStream.finalize();

    // wait for upload to complete
    await uploadPromise;

    console.log(
      "✓ Streaming ZIP archive created successfully using Bun S3 API",
    );
  } catch (error) {
    console.error("streaming ZIP archive creation failed:", error);
    throw new Error(
      `Failed to create streaming ZIP archive: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}
