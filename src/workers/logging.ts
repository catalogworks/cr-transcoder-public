import { albumTranscoderWorkerEvents } from "./albumTranscoderWorker";
import { albumChunkWorkerEvents } from "./albumChunkWorker";
import { albumCoordinatorWorkerEvents } from "./albumCoordinatorWorker";
import { trackTranscoderWorkerEvents } from "./trackTranscoderWorker";

export const workerEvents = () => {
  trackTranscoderWorkerEvents();
  albumTranscoderWorkerEvents();
  albumChunkWorkerEvents();
  albumCoordinatorWorkerEvents();
};
