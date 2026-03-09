export interface FfmpegAudioOptionsWithStreamOut {
  onProcessDataFlushed?: (data: Uint8Array | ArrayBuffer | undefined) => void;
  onProcessDataEnd: (data: Uint8Array | ArrayBuffer | undefined) => void;
}

export type MetadataFormat = "mp3" | "mp4" | "ogg" | "flac" | "wav" | "aiff";
export type MetadataKey =
  | "title"
  | "artist"
  | "album"
  | "year"
  | "genre"
  | "comment"
  | "composer"
  | "track"
  | "label";

export type FormatSpecificKeys = {
  [K in MetadataFormat]: string;
};

export type MetadataKeyMapping = {
  [K in MetadataKey]: FormatSpecificKeys;
};

export const MetadataKeyMap: MetadataKeyMapping = {
  title: {
    mp3: "title",
    mp4: "©nam",
    ogg: "TITLE",
    flac: "TITLE",
    wav: "title",
    aiff: "TIT2",
  },
  artist: {
    mp3: "artist",
    mp4: "©ART",
    ogg: "ARTIST",
    flac: "ARTIST",
    wav: "artist",
    aiff: "TPE1",
  },
  album: {
    mp3: "album",
    mp4: "©alb",
    ogg: "ALBUM",
    flac: "ALBUM",
    wav: "album",
    aiff: "TALB",
  },
  year: {
    mp3: "year",
    mp4: "©day",
    ogg: "DATE",
    flac: "DATE",
    wav: "year",
    aiff: "TYER",
  },
  genre: {
    mp3: "genre",
    mp4: "©gen",
    ogg: "GENRE",
    flac: "GENRE",
    wav: "genre",
    aiff: "TCON",
  },
  comment: {
    mp3: "comment",
    mp4: "©cmt",
    ogg: "DESCRIPTION",
    flac: "DESCRIPTION",
    wav: "comment",
    aiff: "COMM",
  },
  composer: {
    mp3: "composer",
    mp4: "©wrt",
    ogg: "COMPOSER",
    flac: "COMPOSER",
    wav: "composer",
    aiff: "TCOM",
  },
  track: {
    mp3: "track",
    mp4: "trkn",
    ogg: "TRACKNUMBER",
    flac: "TRACKNUMBER",
    wav: "track",
    aiff: "TRCK",
  },
  label: {
    mp3: "publisher",
    mp4: "©pub",
    ogg: "LABEL",
    flac: "LABEL",
    wav: "publisher",
    aiff: "TPUB",
  },
} as const;

export interface MetadataInput extends Partial<Record<MetadataKey, string>> {
  trackTotal?: string;
  [key: string]: string | undefined; // allows for custom keys
}

export type AlbumArtInput =
  | string
  | Buffer
  | { path: string }
  | { buffer: Buffer };

export type Metadata = Record<string, string>;
export type InputFormat = "wav" | "flac" | "aiff";
export type OutputFormat = "mp3" | "mp4" | "aiff" | "flac" | "wav" | "ogg";
export type MP3Bitrate = 192 | 320;
export type MP4Codec = "aac" | "alac";

export interface TranscodeOptions {
  inputFormat: InputFormat;
  outputFormat: OutputFormat;
  mp3Bitrate?: MP3Bitrate;
  mp4Codec?: MP4Codec;
  albumArt?: AlbumArtInput;
  albumArtFormat?: "jpg" | "png";
  metadata?: MetadataInput;
  sampleRate?: number;
  channels?: number;
  stripExistingMetadata?: boolean;
}
