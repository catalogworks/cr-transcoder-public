import { Readable } from "node:stream";
import { _spawn, _spawnBuffer } from "./spawn-utils";
import type {
  AlbumArtInput,
  InputFormat,
  Metadata,
  OutputFormat,
  TranscodeOptions,
} from "./types";

// temp
import { readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMetadataCommands } from "./metadata";

const SUPPORTED_INPUT_FORMATS: InputFormat[] = ["wav", "flac", "aiff"];
const SUPPORTED_OUTPUT_FORMATS: OutputFormat[] = [
  "mp3",
  "mp4",
  "aiff",
  "flac",
  "wav",
  "ogg",
];

export interface AudioInfoOptions {
  metadataTags?: string[];
}

export interface FfmpegAudioInfo {
  codec: string;
  channels: number;
  sampleRate: number;
  bitrate: number;
  duration: number;
  metadata?: Record<string, string>;
}

function isBuffer(art: AlbumArtInput): art is Buffer {
  return Buffer.isBuffer(art);
}

function isBufferObject(art: AlbumArtInput): art is { buffer: Buffer } {
  return (
    typeof art === "object" && "buffer" in art && Buffer.isBuffer(art.buffer)
  );
}

function toBuffer(data: Uint8Array | ArrayBuffer | undefined): Buffer | null {
  if (!data) return null;
  if (data instanceof Uint8Array) {
    return Buffer.from(data);
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  return null;
}

function validateFormats(inputFormat: string, outputFormat: string): void {
  if (!SUPPORTED_INPUT_FORMATS.includes(inputFormat as InputFormat)) {
    throw new Error(`Unsupported input format: ${inputFormat}`);
  }
  if (!SUPPORTED_OUTPUT_FORMATS.includes(outputFormat as OutputFormat)) {
    throw new Error(`Unsupported output format: ${outputFormat}`);
  }
}

function getOutputExtension(options: TranscodeOptions): string {
  if (options.outputFormat === "mp4" && options.mp4Codec === "alac") {
    return "m4a";
  }
  return options.outputFormat;
}

function getTempFilePath(options: TranscodeOptions): string {
  const ext = getOutputExtension(options);
  return join(
    tmpdir(),
    `ffmpeg-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`,
  );
}

async function getTempFileWithExt(ext: string): Promise<string> {
  return join(
    tmpdir(),
    `ffmpeg-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`,
  );
}

function buildFFmpegCommand(
  inputFile: string,
  outputFile: string,
  options: TranscodeOptions,
): string[] {
  const command: string[] = ["ffmpeg"];

  // add primary audio input
  command.push("-i", inputFile);

  // Album art input
  if (options.albumArt && options.outputFormat !== "wav") {
    if (typeof options.albumArt === "string" || "path" in options.albumArt) {
      const artPath =
        typeof options.albumArt === "string"
          ? options.albumArt
          : options.albumArt.path;
      command.push("-i", artPath);
    } else {
      command.push("-i", "pipe:1");
    }
  }

  // Basic mappings
  command.push("-map", "0:a"); // Map audio from first input
  if (options.albumArt && options.outputFormat !== "wav") {
    command.push("-map", "1:v"); // Map video (art) from second input
  }

  // // Add metadata mapping
  // command.push("-map_metadata", "0");

  // Add sample rate and channels if specified
  if (options.sampleRate) {
    command.push("-ar", options.sampleRate.toString());
  }
  if (options.channels) {
    command.push("-ac", options.channels.toString());
  }

  // Set output format and codec
  switch (options.outputFormat) {
    case "mp3":
      command.push(
        "-c:a",
        "libmp3lame",
        "-b:a",
        `${options.mp3Bitrate || 192}k`,
        "-id3v2_version",
        "3",
      );
      break;
    case "mp4":
      if (options.mp4Codec === "alac") {
        command.push("-c:a", "alac", "-movflags", "+faststart", "-f", "ipod");
      } else {
        command.push("-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart");
      }
      break;
    case "ogg":
      command.push("-c:a", "libvorbis", "-q:a", "6");
      break;
    case "flac":
      command.push("-c:a", "flac", "-compression_level", "8");
      break;
    case "wav":
      command.push("-c:a", "pcm_s16le");
      break;
    case "aiff":
      command.push("-c:a", "pcm_s16be", "-f", "aiff");
      break;
  }

  // Add metadata commands
  if (options.metadata && options.outputFormat !== "wav") {
    command.push(...buildMetadataCommands(options));
  }

  // Handle album art for specific formats
  if (options.albumArt && options.outputFormat !== "wav") {
    switch (options.outputFormat) {
      case "mp3":
        command.push("-c:v", "mjpeg", "-disposition:v", "attached_pic");
        break;
      case "mp4":
        command.push("-c:v", "png", "-disposition:v", "attached_pic");
        break;
      case "ogg":
        command.push("-c:v", "libtheora", "-disposition:v", "attached_pic");
        break;
      case "flac":
        command.push("-c:v", "png", "-disposition:v", "attached_pic");
        break;
    }
  }

  command.push("-y", outputFile);

  console.log("FFmpeg command:", command);
  return command;
}

export async function transcode(
  inputFile: string | ReadableStream<Uint8Array>,
  outputFile: string,
  options: TranscodeOptions,
): Promise<void> {
  validateFormats(options.inputFormat, options.outputFormat);

  const command = buildFFmpegCommand(
    inputFile instanceof ReadableStream ? "pipe:0" : inputFile,
    outputFile,
    options,
  );

  const spawnOptions: Parameters<typeof _spawn>[0] = {
    args: command,
    input: inputFile instanceof ReadableStream ? inputFile : undefined,
  };

  try {
    await _spawn(spawnOptions);
  } catch (error) {
    const e = error as Error;
    throw new Error(`Transcoding failed: ${e.message}`);
  }
}

export async function transcodeToStream(
  inputFile: string | ReadableStream<Uint8Array>,
  options: TranscodeOptions,
): Promise<Readable> {
  validateFormats(options.inputFormat, options.outputFormat);

  const command = buildFFmpegCommand(
    inputFile instanceof ReadableStream ? "pipe:0" : inputFile,
    "pipe:1", // output to pipe instead of file
    options,
  );

  const outputStream = new Readable({
    read() {
      // Do nothing
    },
  });

  await _spawn({
    args: command,
    input: inputFile instanceof ReadableStream ? inputFile : undefined,
    output: {
      onProcessDataFlushed: (data: Uint8Array | ArrayBuffer | undefined) => {
        const buffer = toBuffer(data);
        if (buffer) {
          outputStream.push(buffer);
        }
      },
      onProcessDataEnd: () => {
        outputStream.push(null);
      },
    },
  });

  return outputStream;
}

export async function transcodeToReadableStream(
  inputFile: string | ReadableStream<Uint8Array>,
  options: TranscodeOptions,
): Promise<ReadableStream<Uint8Array>> {
  validateFormats(options.inputFormat, options.outputFormat);

  const tempOutputPath = getTempFilePath(options);
  let tempArtPath: string | undefined;
  const cleanupPaths: string[] = [tempOutputPath];

  try {
    // If we have album art as a buffer, write it to a temp file
    if (
      options.albumArt &&
      (isBuffer(options.albumArt) || isBufferObject(options.albumArt))
    ) {
      const artBuffer = isBuffer(options.albumArt)
        ? options.albumArt
        : options.albumArt.buffer;
      tempArtPath = await getTempFileWithExt(
        options.albumArtFormat ? options.albumArtFormat : "jpg",
      ); // Assuming JPEG, adjust if needed
      await writeFile(tempArtPath, new Uint8Array(artBuffer));
      cleanupPaths.push(tempArtPath);
    }

    const command = buildFFmpegCommand(
      inputFile instanceof ReadableStream ? "pipe:0" : inputFile,
      tempOutputPath,
      {
        ...options,
        albumArt: tempArtPath || options.albumArt, // Use temp path for buffer-based art
      },
    );

    let cleanupAttempted = false;

    return new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          await _spawn({
            args: command,
            input: inputFile instanceof ReadableStream ? inputFile : undefined,
          });

          const fileData = await readFile(tempOutputPath);
          controller.enqueue(new Uint8Array(fileData));
          controller.close();
        } catch (error) {
          console.error("FFmpeg process error:", error);
          controller.error(error);
        } finally {
          if (!cleanupAttempted) {
            cleanupAttempted = true;
            await Promise.all(
              cleanupPaths.map((path) =>
                unlink(path).catch((err) =>
                  console.error(`Failed to cleanup temp file ${path}:`, err),
                ),
              ),
            );
          }
        }
      },
      cancel() {
        if (!cleanupAttempted) {
          cleanupAttempted = true;
          Promise.all(
            cleanupPaths.map((path) =>
              unlink(path).catch((err) =>
                console.error(
                  `Failed to cleanup temp file ${path} on cancel:`,
                  err,
                ),
              ),
            ),
          );
        }
      },
    });
  } catch (error) {
    // clean up temp files if something fails during setup
    await Promise.all(
      cleanupPaths.map((path) =>
        unlink(path).catch((err) =>
          console.error(`Failed to cleanup temp file ${path} on error:`, err),
        ),
      ),
    );
    throw error;
  }
}

// Helper to check if format needs temp file
function formatNeedsTempFile(format: OutputFormat): boolean {
  return ["mp4"].includes(format);
}

export async function transcodeBuffer(
  inputBuffer: Uint8Array,
  options: TranscodeOptions,
): Promise<Uint8Array> {
  validateFormats(options.inputFormat, options.outputFormat);

  const command = buildFFmpegCommand("pipe:0", "pipe:1", options);

  try {
    return await _spawnBuffer({ args: command, input: inputBuffer });
  } catch (error) {
    const e = error as Error;
    throw new Error(`Transcoding failed: ${e.message}`);
  }
}

export async function getMetadata(
  inputFile: string | Uint8Array,
): Promise<unknown> {
  const command = [
    "ffprobe",
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    inputFile instanceof Uint8Array ? "pipe:0" : inputFile,
  ];

  try {
    const result =
      inputFile instanceof Uint8Array
        ? await _spawnBuffer({ args: command, input: inputFile })
        : await _spawn({ args: command });

    return JSON.parse(new TextDecoder().decode(result));
  } catch (error) {
    const e = error as Error;
    throw new Error(`Failed to get metadata: ${e.message}`);
  }
}

export async function getAudioInfo(
  filePath: string,
  options?: AudioInfoOptions,
): Promise<FfmpegAudioInfo[]> {
  const metadataTags = options?.metadataTags || [];
  const args = [
    "ffprobe",
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
  ];

  if (metadataTags.length > 0) {
    args.push("-show_entries", `format_tags=${metadataTags.join(",")}`);
  }

  args.push(filePath);

  try {
    console.log("Running FFprobe with args:", args);
    const result = await _spawn({ args });
    const stdout = new TextDecoder().decode(result);

    const parsedOutput = JSON.parse(stdout) as {
      streams: Array<{
        codec_name: string;
        codec_type: string;
        sample_rate: string;
        channels: number;
        bit_rate: string;
        duration: string;
      }>;
      format: {
        duration: string;
        bit_rate: string;
        tags?: Record<string, string>;
      };
    };

    const audioStreams = parsedOutput.streams.filter(
      (stream) => stream.codec_type === "audio",
    );

    return audioStreams.map((stream) => {
      const info: FfmpegAudioInfo = {
        codec: stream.codec_name,
        channels: stream.channels,
        sampleRate: Number.parseInt(stream.sample_rate),
        bitrate: Number.parseInt(
          stream.bit_rate || parsedOutput.format.bit_rate,
        ),
        duration: Number.parseFloat(
          stream.duration || parsedOutput.format.duration,
        ),
      };

      if (parsedOutput.format.tags && metadataTags.length > 0) {
        info.metadata = {};
        for (const tag of metadataTags) {
          if (parsedOutput.format.tags[tag]) {
            info.metadata[tag] = parsedOutput.format.tags[tag];
          }
        }
      }

      return info;
    });
  } catch (error) {
    const e = error as Error;
    console.error("Error in getAudioInfo:", e);
    throw new Error(`Failed to get audio info: ${e.message}`);
  }
}

export function extractFFMpegError(stderr: string): string {
  return stderr
    .split(/\r\n|\r|\n/g)
    .filter((message) => message.charAt(0) !== " " && message.charAt(0) !== "[")
    .join("\n");
}
