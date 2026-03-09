import IORedis from "ioredis";

const useLocalRedis = process.env.USE_LOCAL_REDIS === "true";

const redisPortJobs: number = Number.parseInt(
  process.env.REDIS_PORT_JOBS ? process.env.REDIS_PORT_JOBS : "6379",
);

const redistHostJobs: string = process.env.REDIS_HOST_JOBS
  ? process.env.REDIS_HOST_JOBS
  : "localhost";
const redistPasswordJobs: string = process.env.REDIS_PASSWORD_JOBS
  ? process.env.REDIS_PASSWORD_JOBS
  : "";

export const redisConnectionJobs = new IORedis({
  family: 0,
  host: redistHostJobs,
  port: redisPortJobs,
  password: redistPasswordJobs,
  maxRetriesPerRequest: null,
  tls: useLocalRedis ? undefined : {},
});
