import {
  type Metadata,
  type MetadataInput,
  type MetadataKey,
  MetadataKeyMap,
  type OutputFormat,
  type TranscodeOptions,
} from "./types";

// type guard for MetadataKey
function isKnownMetadatakey(key: string): key is MetadataKey {
  return key in MetadataKeyMap;
}

export const mapMetadataKeys = (
  metadata: MetadataInput,
  format: OutputFormat,
): string[] => {
  const commands: string[] = [];

  for (const [key, value] of Object.entries(metadata)) {
    // handle special cases first
    if (format === "mp4" && key === "track") {
      // MP4 track numbers need special handling
      commands.push("-metadata", `trkn=${value}/${metadata.trackTotal || "0"}`);
      continue;
    }

    if (isKnownMetadatakey(key)) {
      const mappedKey = MetadataKeyMap[key][format];
      commands.push("-metadata", `${mappedKey}=${value}`);
    } else {
      // use format specific key for custom tags
      switch (format) {
        case "mp4":
          commands.push("-metadata", `©${key}=${value}`);
          break;
        case "ogg":
        case "flac":
          commands.push("-metadata", `${key.toUpperCase()}=${value}`);
          break;
        default:
          commands.push("-metadata", `${key}=${value}`);
      }
    }
  }

  return commands;
};

export const buildMetadataCommands = (options: TranscodeOptions): string[] => {
  const commands: string[] = [];
  const format = options.outputFormat;
  const metadata = options.metadata;

  if (options.stripExistingMetadata) {
    commands.push("-map_metadata", "-1");
  }

  if (!metadata || format === "wav") {
    return commands;
  }

  switch (format) {
    case "mp3":
      commands.push("-id3v2_version", "3");
      break;
    case "mp4":
      commands.push("-movflags", "use_metadata_tags");
      break;
    case "aiff":
      commands.push("-write_id3v2", "1");
      break;
  }

  commands.push(...mapMetadataKeys(metadata, format));

  return commands;
};
