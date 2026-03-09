import type { Readable } from "node:stream";

export const readableToReadableStream = (
  stream: Readable,
): ReadableStream<Uint8Array> => {
  return new ReadableStream({
    start(controller) {
      stream.on("data", (chunk: Buffer) => {
        controller.enqueue(new Uint8Array(chunk));
      });

      stream.on("end", () => {
        controller.close();
      });

      stream.on("error", (error: unknown) => {
        controller.error(error);
      });
    },

    cancel() {
      stream.destroy();
    },
  });
};

export async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Uint8Array[] = [];

  for await (const chunk of stream) {
    chunks.push(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk));
  }

  return Buffer.concat(chunks);
}
