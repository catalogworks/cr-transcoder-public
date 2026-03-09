import { HASURA_GRAPHQL_ADMIN_SECRET } from "../constants/hasura";
import type { TrackTranscodeBody } from "../types/body";
import { extractYearFromTimestamp } from "../utils/date";
import { fetchFromCatalogAPI } from "../utils/fetchFromCatalogAPI";
import { getInputFormatFromMime } from "../utils/fileUtils";

type PartialTrackTranscodeBody = Omit<
  TrackTranscodeBody,
  "outputFormat" | "mp3Bitrate" | "mp4Codec"
>;

interface TrackResponse {
  tracks: {
    id: string;
    title: string;
    artist: {
      name: string;
      is_label: boolean;
    };
    arweave_tx_id_artwork: string;
    arweave_tx_id_lossless_audio: string | null;
    ipfs_hash_audio: string | null;
    release_date: string;
    mime_type: string;
    collaborators: {
      type: string;
      user: {
        is_label: boolean;
        name: string;
      };
    }[];
    release?: {
      title: string;
      release_genre: {
        name: string;
      };
      label: string | null;
    }[];
  }[];
}

const getTrackArtistAndLabel = (
  track: TrackResponse["tracks"][0],
): { artist: string; label: string | undefined } => {
  let artist = "";
  let label = undefined;

  // check if there's a release-level label
  if (track.release?.[0]?.label) {
    label = track.release[0].label;
  } else if (track.artist.is_label) {
    // no release label and track artist is a label, use that
    label = track.artist.name;
  }

  if (track.artist.is_label) {
    // look for artist in collaborators if track artist is a label
    if (track.collaborators) {
      const artistCollaborator = track.collaborators.find(
        (collab) => collab.type === "Artist" && !collab.user.is_label,
      );
      if (artistCollaborator) {
        artist = artistCollaborator.user.name;
      } else {
        // if no artist collaborator found, use the label as artist
        artist = track.artist.name;
      }
    }
  } else {
    // if track artist is not a label, they're the artist
    artist = track.artist.name;
  }

  return { artist, label };
};

export const getTrackForDownloadQuery = async (trackId: string) => {
  const query = `
query GetTrackForDownload($trackId: uuid!) {
  tracks(where: {id: {_eq: $trackId}}) {
    id
    title
    artist {
      name
      is_label
    }
    arweave_tx_id_artwork
    arweave_tx_id_lossless_audio
    ipfs_hash_audio
    release_date
    mime_type
    collaborators {
      type
      user {
        is_label
        name
      }
    }
    release {
      title
      release_genre {
        name
      }
      label
    }
  }
}
    `;

  const headers = {
    "Content-Type": "application/json",
    "x-hasura-admin-secret": HASURA_GRAPHQL_ADMIN_SECRET,
  };

  const body = JSON.stringify({
    query,
    variables: { trackId: trackId },
  });

  try {
    const response = await fetchFromCatalogAPI<TrackResponse>({
      method: "POST",
      headers: headers,
      body,
    });

    const result = response;
    console.log(result);

    const { artist, label } = getTrackArtistAndLabel(result.data.tracks[0]);
    const returnData: PartialTrackTranscodeBody = {
      trackId: trackId,
      artworkTxId: result.data.tracks[0].arweave_tx_id_artwork,
      audioTxId:
        result.data.tracks[0].arweave_tx_id_lossless_audio || undefined,
      audioIpfsHash: result.data.tracks[0].ipfs_hash_audio || undefined,
      metadata: {
        title: result.data.tracks[0].title,
        artist: artist,
        year: extractYearFromTimestamp(result.data.tracks[0].release_date),
        label: label || "",
      },
      inputFormat: getInputFormatFromMime(result.data.tracks[0].mime_type),
    };

    return returnData;
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to fetch track for download: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};
