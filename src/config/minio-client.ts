import { Client, type S3Error } from "minio";

export const MINIO_CONFIG = {
  PORT: 3000,
  MAX_CONCURRENT_JOBS: 5,
  MINIO_ENDPOINT: process.env.MINIO_ENDPOINT || "0.0.0.0",
  MINIO_PUBLIC_ENDPOINT:
    process.env.NODE_ENV === "production"
      ? process.env.MINIO_PUBLIC_ENDPOINT || "0.0.0.0"
      : process.env.MINIO_ENDPOINT || "0.0.0.0",
  MINIO_PORT: Number.parseInt(process.env.MINIO_PORT as string) || 9000,
  MINIO_USE_SSL: process.env.NODE_ENV === "production",
  MINIO_ACCESS_KEY: process.env.MINIO_ACCESS_KEY || "minio",
  MINIO_SECRET_KEY: process.env.MINIO_SECRET_KEY || "minio123",
  MINIO_BUCKET: process.env.MINIO_BUCKET || "transcoded-audio",
  RETENTION_DAYS: 30,
  MINIO_PUBLIC_PORT:
    Number.parseInt(process.env.MINIO_PUBLIC_PORT as string) || 9000,
};

export const MINIO_TEMP_BUCKET = process.env.MINIO_TEMP_BUCKET || "temp";
export const MINIO_BUCKET = MINIO_CONFIG.MINIO_BUCKET;

export const minioClient = new Client({
  endPoint: MINIO_CONFIG.MINIO_ENDPOINT,
  port: MINIO_CONFIG.MINIO_PORT,
  useSSL: false,
  accessKey: MINIO_CONFIG.MINIO_ACCESS_KEY,
  secretKey: MINIO_CONFIG.MINIO_SECRET_KEY,
});

export const minioPublicClient = new Client({
  endPoint: MINIO_CONFIG.MINIO_PUBLIC_ENDPOINT,
  port: MINIO_CONFIG.MINIO_PUBLIC_PORT,
  useSSL: MINIO_CONFIG.MINIO_USE_SSL,
  accessKey: MINIO_CONFIG.MINIO_ACCESS_KEY,
  secretKey: MINIO_CONFIG.MINIO_SECRET_KEY,
});

export const setupMinioLifecycle = async (client: Client) => {
  const lifeCycleConfig = {
    Rule: [
      {
        ID: "expire-audio-files",
        Status: "Enabled",
        Filter: {
          Prefix: "", // apply to all
        },
        Expiration: {
          Days: MINIO_CONFIG.RETENTION_DAYS,
        },
      },
    ],
  };
  const bucketConfigs = [
    { name: MINIO_BUCKET, config: lifeCycleConfig },
    { name: MINIO_TEMP_BUCKET, config: lifeCycleConfig },
  ];

  for (const config of bucketConfigs) {
    try {
      // try to set lifecycle policy
      await client.setBucketLifecycle(config.name, config.config);
    } catch (error) {
      if ((error as S3Error).code === "NoSuchBucket") {
        try {
          await client.makeBucket(config.name);
          await client.setBucketLifecycle(config.name, config.config);
        } catch (createError) {
          console.error(
            `Failed to create bucket ${config.name}: ${createError}`,
          );
          throw createError;
        }
      } else {
        console.error(
          `Failed to set lifecycle policy for bucket ${config.name}: ${error}`,
        );
        throw error;
      }
    }
  }
};
