import type { Subprocess } from "bun";
import { logSystemLimits } from "./logSystemLimits";
import type { FfmpegAudioOptionsWithStreamOut } from "./types";

// Constants for resource management
const PROCESS_TIMEOUT = 300000; // 5 minutes
const MAX_QUEUE_SIZE = 512;
const THREAD_COUNT = 1;

export function extractError(stderr: string): string {
  return stderr
    .split(/\r\n|\r|\n/g)
    .filter((message) => message.charAt(0) !== " " && message.charAt(0) !== "[")
    .join("\n");
}

function addResourceConstraints(args: string[]): string[] {
  const [cmd, ...rest] = args;
  return [
    cmd,
    "-threads",
    `${THREAD_COUNT}`,
    "-thread_queue_size",
    `${MAX_QUEUE_SIZE}`,
    ...rest,
  ];
}

async function writeDataToProcess(
  proc: Subprocess<"pipe", "pipe", "pipe">,
  data: Uint8Array | Buffer,
): Promise<void> {
  await proc.stdin.write(data);
  await proc.stdin.flush();
}

async function handleProcessInput(
  proc: Subprocess<"pipe", "pipe", "pipe">,
  input?: ReadableStream<Uint8Array>,
  albumArt?: Buffer,
): Promise<void> {
  try {
    if (input) {
      const reader = input.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          await writeDataToProcess(proc, value);
        }
      } finally {
        reader.releaseLock();
      }
    }

    if (albumArt) {
      await writeDataToProcess(proc, albumArt);
    }

    proc.stdin.end();
  } catch (error) {
    console.error("Error processing input:", error);
    throw error;
  }
}

async function handleProcessOutput(
  proc: Subprocess<"pipe", "pipe", "pipe">,
  output?: FfmpegAudioOptionsWithStreamOut,
): Promise<Uint8Array> {
  const reader = proc.stdout.getReader();
  const sink = new Bun.ArrayBufferSink();
  sink.start({ asUint8Array: true });

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        const finalData = sink.end() as Uint8Array;
        output?.onProcessDataEnd?.(finalData);
        return finalData;
      }
      sink.write(value);
      output?.onProcessDataFlushed?.(value);
    }
  } finally {
    reader.releaseLock();
  }

  throw new Error("Process ended without producing data");
}

async function cleanupProcess(proc: Subprocess<"pipe", "pipe", "pipe">) {
  try {
    proc.kill();
    proc.stdin.end();

    // Release readers if they exist
    for (const stream of [proc.stdout, proc.stderr]) {
      try {
        const reader = stream.getReader();
        reader.releaseLock();
      } catch (e) {
        // Reader might not exist or already be released
      }
    }
  } catch (error) {
    console.error("Error cleaning up process:", error);
  }
}

export async function _spawn({
  args,
  input,
  output,
  albumArt,
}: {
  args: string[];
  input?: ReadableStream<Uint8Array>;
  output?: FfmpegAudioOptionsWithStreamOut;
  albumArt?: Buffer;
}): Promise<Uint8Array> {
  console.log("Current system state:");
  await logSystemLimits();

  const constrainedArgs = addResourceConstraints(args);

  const proc = Bun.spawn(constrainedArgs, {
    stderr: "pipe",
    stdin: "pipe",
    stdout: "pipe",
    env: {
      ...process.env,
      FFMPEG_THREADS: `${THREAD_COUNT}`,
      FFREPORT: "level=32",
    },
  });

  // Set up timeout
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      cleanupProcess(proc);
      reject(new Error("Process timed out"));
    }, PROCESS_TIMEOUT);
  });

  try {
    // Race between process completion and timeout
    const [inputPromise, outputPromise] = await Promise.race([
      Promise.all([
        handleProcessInput(proc, input, albumArt),
        handleProcessOutput(proc, output),
      ]),
      timeoutPromise,
    ]);

    const exitCode = await proc.exited;

    console.log(
      `FFMPEG process exited with code ${exitCode}. Updated system state:`,
    );
    await logSystemLimits();

    if (exitCode !== 0) {
      const stderr = await new Response(proc.stderr).text();
      const errors = extractError(stderr);
      throw new Error(errors);
    }

    return outputPromise;
  } catch (error) {
    await cleanupProcess(proc);
    throw error;
  }
}

export async function _spawnBuffer({
  args,
  input,
  timeout = 30000,
}: {
  args: string[];
  input: Uint8Array;
  timeout?: number;
}): Promise<Uint8Array> {
  const constrainedArgs = addResourceConstraints(args);

  const proc = Bun.spawn(constrainedArgs, {
    stdin: "pipe",
    stderr: "pipe",
    stdout: "pipe",
  });

  const sink = new Bun.ArrayBufferSink();
  sink.start({ asUint8Array: true });

  try {
    const processPromise = (async () => {
      await proc.stdin.write(input);
      proc.stdin.end();

      const reader = proc.stdout.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sink.write(value);
        }
      } finally {
        reader.releaseLock();
      }

      const exitCode = await proc.exited;

      if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        const errors = extractError(stderr);
        throw new Error(
          `Process exited with code ${exitCode}. Errors: ${errors}`,
        );
      }

      return sink.end() as Uint8Array;
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        cleanupProcess(proc);
        reject(new Error("Process timed out"));
      }, timeout);
    });

    return await Promise.race([processPromise, timeoutPromise]);
  } catch (error) {
    await cleanupProcess(proc);
    throw error;
  }
}
