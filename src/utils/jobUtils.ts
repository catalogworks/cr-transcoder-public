import type {
  AlbumTranscodeJob,
  AlbumValidationResult,
  TrackTranscodeJob,
  TrackValidationResult,
  TranscodeJob,
} from "../types/types";
import { getMinioPathForAlbum, getMinioPathForTrack } from "./formatPaths";
import {
  getMinioAlbumPath,
  getMinioAlbumTrackPath,
  getMinioTrackPath,
} from "./minioPath";

import { generateIdFromManyUrls, generateIdFromUrl } from "../utils";
import { checkIfArweaveIdHasBeenUpdated } from "./checkArweaveId";
import { checkIfContentHasBeenUpdated } from "./contentUpdateCheck";
import {
  getFileExtensionAudio,
  getFileExtensionFromInputFormat,
} from "./fileUtils";
import {
  checkIfFileExistsInMinio,
  checkIfFileExistsInMinioWithStats,
  fetchAllSharedAlbumFileURLsFromMinio,
  fetchFileURLFromMinio,
  fetchSharedFileURLFromMinio,
} from "./minioFetchers";

const checkIfTrackExistsInAlbumPath = async (
  job: AlbumTranscodeJob,
  trackId: string,
): Promise<TrackValidationResult> => {
  const track = job.tracks.find((t) => t.trackId === trackId);
  if (!track) {
    return {
      exists: false,
      path: getMinioAlbumPath(job),
      trackId: trackId,
      needsUpdate: true,
    };
  }

  const fullPath = getMinioAlbumTrackPath(job, trackId, {
    artist: track.metadata.artist,
    title: track.metadata.title,
  });

  try {
    const stats = await checkIfFileExistsInMinioWithStats(fullPath);

    if (!stats) {
      return {
        exists: false,
        path: getMinioAlbumPath(job),
        trackId: trackId,
        needsUpdate: true,
      };
    }
    return {
      exists: true,
      path: getMinioAlbumPath(job),
      trackId: trackId,
      lastModified: stats?.lastModified,
      needsUpdate: false,
    };
  } catch (error) {
    return {
      exists: false,
      path: getMinioAlbumPath(job),
      trackId: trackId,
      needsUpdate: true,
    };
  }
};

export const checkIfTranscodedTrackIsAvailable = async (
  job: TrackTranscodeJob,
): Promise<TrackValidationResult> => {
  const path = getMinioTrackPath(job);

  try {
    // @todo : check for artwork
    const metadata = job.metadata;
    const expectedExtension = getFileExtensionAudio(job.outputFormat);
    const expectedFilePath = `${metadata.artist} - ${metadata.title}${expectedExtension}`;
    const stats = await checkIfFileExistsInMinioWithStats(
      `${path}/${expectedFilePath}`,
    );

    if (!stats) {
      throw new Error("path does not exist");
    }

    const [trackUpdated, artworkUpdated] = await Promise.all([
      checkIfContentHasBeenUpdated(
        job.audioTxId || job.audioIpfsHash,
        stats?.lastModified,
      ),
      checkIfContentHasBeenUpdated(job.artworkTxId, stats?.lastModified),
    ]);

    return {
      exists: true,
      path: path,
      trackId: job.trackId,
      lastModified: stats?.lastModified,
      needsUpdate: trackUpdated || artworkUpdated,
    };
  } catch (error) {
    console.error(error);
    return {
      exists: false,
      path: path,
      trackId: job.trackId,
      needsUpdate: true,
    };
  }
};

export const checkIfTranscodedAlbumIsAvailable = async (
  job: AlbumTranscodeJob,
): Promise<AlbumValidationResult> => {
  // check if all tracks exist and get their status
  const trackResults = await Promise.all(
    job.tracks.map((track) =>
      checkIfTrackExistsInAlbumPath(job, track.trackId),
    ),
  );

  const missingTracks = trackResults
    .filter((result) => !result.exists)
    .map((result) => result.trackId);

  const existingTracks = trackResults
    .filter((result) => result.exists)
    .map((result) => result.trackId);

  // find most recent lastModified date from existing tracks
  const mostRecentUpdate = trackResults
    .filter((r) => r.lastModified)
    .reduce(
      (latest, current) => {
        if (
          !latest ||
          (current.lastModified && current.lastModified > latest)
        ) {
          return current.lastModified;
        }
        return latest;
      },
      undefined as Date | undefined,
    );

  // check if any content has been updated
  const contentChecks = await Promise.all([
    // check album artwork
    checkIfContentHasBeenUpdated(job.artworkTxId, mostRecentUpdate),
    // check tracks
    ...job.tracks.map((track) =>
      checkIfContentHasBeenUpdated(
        track.audioTxId || track.audioIpfsHash,
        trackResults.find((r) => r.trackId === track.trackId)?.lastModified,
      ),
    ),
  ]);

  const needsUpdate =
    missingTracks.length > 0 || contentChecks.some((updated) => updated);

  return {
    isComplete: missingTracks.length === 0,
    tracks: trackResults,
    needsUpdate,
    missingTracks,
    existingTracks,
  };
};
