import { t } from "elysia";
import type { Static } from "elysia";
import type { AlbumTranscodeJob, TrackTranscodeJob } from "./types";

export const TrackTranscodeBody = t.Object({
  trackId: t.String(),
  audioTxId: t.Optional(t.String()),
  audioIpfsHash: t.Optional(t.String()),
  artworkTxId: t.String(),
  metadata: t.Record(t.String(), t.String()),
  inputFormat: t.Union([
    t.Literal("wav"),
    t.Literal("flac"),
    t.Literal("aiff"),
  ]),
  outputFormat: t.Union([
    t.Literal("mp3"),
    t.Literal("mp4"),
    t.Literal("aiff"),
    t.Literal("flac"),
    t.Literal("wav"),
    t.Literal("ogg"),
  ]),
  mp3Bitrate: t.Optional(t.Union([t.Literal(192), t.Literal(320)])),
  mp4Codec: t.Optional(t.Union([t.Literal("aac"), t.Literal("alac")])),
});

export const TrackTranscodeMinimalBody = t.Object({
  trackId: t.String(),
  outputFormat: t.Union([
    t.Literal("mp3"),
    t.Literal("mp4"),
    t.Literal("aiff"),
    t.Literal("flac"),
    t.Literal("wav"),
    t.Literal("ogg"),
  ]),
  mp3Bitrate: t.Optional(t.Union([t.Literal(192), t.Literal(320)])),
  mp4Codec: t.Optional(t.Union([t.Literal("aac"), t.Literal("alac")])),
});

export const AlbumTranscodeBody = t.Object({
  releaseId: t.String(),
  artworkTxId: t.String(),
  metadata: t.Record(t.String(), t.String()),
  tracks: t.Array(
    t.Object({
      trackId: t.String(),
      audioTxId: t.Optional(t.String()),
      audioIpfsHash: t.Optional(t.String()),
      metadata: t.Record(t.String(), t.String()),
      inputFormat: t.Union([
        t.Literal("wav"),
        t.Literal("flac"),
        t.Literal("aiff"),
      ]),
    }),
  ),
  inputFormat: t.Union([
    t.Literal("wav"),
    t.Literal("flac"),
    t.Literal("aiff"),
  ]),
  outputFormat: t.Union([
    t.Literal("mp3"),
    t.Literal("mp4"),
    t.Literal("aiff"),
    t.Literal("flac"),
    t.Literal("wav"),
    t.Literal("ogg"),
  ]),
  mp3Bitrate: t.Optional(t.Union([t.Literal(192), t.Literal(320)])),
  mp4Codec: t.Optional(t.Union([t.Literal("aac"), t.Literal("alac")])),
});

export const AlbumTranscodeMinimalBody = t.Object({
  releaseId: t.String(),
  outputFormat: t.Union([
    t.Literal("mp3"),
    t.Literal("mp4"),
    t.Literal("aiff"),
    t.Literal("flac"),
    t.Literal("wav"),
    t.Literal("ogg"),
  ]),
  mp3Bitrate: t.Optional(t.Union([t.Literal(192), t.Literal(320)])),
  mp4Codec: t.Optional(t.Union([t.Literal("aac"), t.Literal("alac")])),
});

export type TrackTranscodeBody = Static<typeof TrackTranscodeBody>;
export type AlbumTranscodeBody = Static<typeof AlbumTranscodeBody>;
export type TrackTranscodeMinimalBody = Static<
  typeof TrackTranscodeMinimalBody
>;
export type AlbumTranscodeMinimalBody = Static<
  typeof AlbumTranscodeMinimalBody
>;
