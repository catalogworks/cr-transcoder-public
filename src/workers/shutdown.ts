import { albumTranscoderWorker } from "./albumTranscoderWorker";
import { albumChunkWorker } from "./albumChunkWorker";
import { albumCoordinatorWorker } from "./albumCoordinatorWorker";
import { trackTranscoderWorker } from "./trackTranscoderWorker";

export const gracefulWorkersShutdown = async (signal: string) => {
  console.log(`Received signal: ${signal}. Starting graceful shutdown...`);

  await Promise.all([
    albumTranscoderWorker.close(),
    albumChunkWorker.close(),
    albumCoordinatorWorker.close(),
    trackTranscoderWorker.close(),
  ]);
  console.log("Graceful shutdown complete.");
  process.exit(0);
};
