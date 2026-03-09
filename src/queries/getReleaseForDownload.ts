import { HASURA_GRAPHQL_ADMIN_SECRET } from "../constants/hasura";
import type { AlbumTranscodeBody } from "../types/body";
import { extractYearFromTimestamp } from "../utils/date";
import { fetchFromCatalogAPI } from "../utils/fetchFromCatalogAPI";
import { getInputFormatFromMime } from "../utils/fileUtils";
interface ReleaseResponse {
  releases: {
    artwork_uri: string;
    title: string;
    id: string;
    release_genre: {
      name: string;
    } | null;
    release_collaborators:
      | {
          type: string;
          user: {
            name: string;
          };
        }[]
      | null;
    creator: {
      name: string;
      is_label: boolean;
    };
    release_date: string;
    label: string | null;
    tracks: {
      order: number;
      track: {
        id: string;
        title: string;
        arweave_tx_id_lossless_audio: string | null;
        ipfs_hash_audio: string | null;
        mime_type: string;
        artist: {
          name: string;
          is_label: boolean;
        };
        collaborators: {
          type: string;
          user: {
            name: string;
            is_label: boolean;
          };
        }[];
      };
    }[];
  }[];
}

type PartialAlbumTranscodeBody = Omit<
  AlbumTranscodeBody,
  "outputFormat" | "mp3Bitrate" | "mp4Codec"
>;

const getReleaseArtistAndLabel = (
  release: ReleaseResponse["releases"][0],
): { artist: string; label: string | undefined } => {
  let artist = "";
  let label = undefined;

  // first check if there's an label field set
  if (release.label) {
    label = release.label;
  } else if (release.creator.is_label) {
    // no label field, creator is label, use creator name
    label = release.creator.name;
  }

  if (release.creator.is_label) {
    // look for artists in release_collaborators
    if (release.release_collaborators) {
      const artistCollaborator = release.release_collaborators.find(
        (collab) => collab.type === "Artist",
      );
      if (artistCollaborator) {
        artist = artistCollaborator.user.name;
      } else {
        // if no artist collaborator found, use the label as artist
        artist = release.creator.name;
      }
    }
  } else {
    // if creator is not a label, set it as the artist
    artist = release.creator.name;
  }
  return { artist, label };
};

const getTrackArtistAndLabel = (
  track: ReleaseResponse["releases"][0]["tracks"][0],
  releaseLabel: string | null,
): { artist: string; label: string | undefined } => {
  let artist = "";
  let label = undefined;

  // check for release level label
  if (releaseLabel) {
    label = releaseLabel;
  } else if (track.track.artist.is_label) {
    // no release label and track artist is label, set it as label
    label = track.track.artist.name;
  }

  if (track.track.artist.is_label) {
    // look for artist in collaborators
    if (track.track.collaborators) {
      const artistCollaborator = track.track.collaborators.find(
        (collab) => collab.type === "Artist" && !collab.user.is_label,
      );
      if (artistCollaborator) {
        artist = artistCollaborator.user.name;
      } else {
        // if no artist collaborator found, use the label as artist
        artist = track.track.artist.name;
      }
    }
  } else {
    // if track artist is not a label, set it as artist
    artist = track.track.artist.name;
  }
  return { artist, label };
};

export const getReleaseForDownloadQuery = async (releaseId: string) => {
  const query = `
query GetReleaseForDownload($releaseId: uuid!) {
  releases(where: {id: {_eq: $releaseId}}) {
    artwork_uri
    title
    id
    release_date
    release_genre {
      name
    }
    release_collaborators {
      type
      user {
        name
      }
    }
    creator {
      name
      is_label
    }
    label
    tracks(order_by: {order: asc}) {
      order
      track {
        id
        title
        arweave_tx_id_lossless_audio
        ipfs_hash_audio
        mime_type
        artist {
          name
          is_label
        }
        collaborators {
          type
          user {
            name
            is_label
          }
        }
      }
    }
  }
}
    `;

  const headers = {
    "Content-Type": "application/json",
    "x-hasura-admin-secret": HASURA_GRAPHQL_ADMIN_SECRET,
  };

  const body = JSON.stringify({
    query: query,
    variables: { releaseId: releaseId },
  });

  try {
    const response = await fetchFromCatalogAPI<ReleaseResponse>({
      method: "POST",
      headers: headers,
      body,
    });

    const result = response;

    console.log(result);

    //format to input shape

    const releaseArtistAndLabel = getReleaseArtistAndLabel(
      result.data.releases[0],
    );

    const release = result.data.releases[0];
    const returnData: PartialAlbumTranscodeBody = {
      releaseId: releaseId,
      artworkTxId: result.data.releases[0].artwork_uri,
      metadata: {
        title: result.data.releases[0].title,
        genre: result.data.releases[0].release_genre
          ? result.data.releases[0].release_genre.name
          : "",
        artist: releaseArtistAndLabel.artist,
        album: result.data.releases[0].title,
        year: extractYearFromTimestamp(result.data.releases[0].release_date),
        label: releaseArtistAndLabel.label || "",
      },
      tracks: result.data.releases[0].tracks.map((track) => {
        const { artist, label } = getTrackArtistAndLabel(track, release.label);
        return {
          trackId: track.track.id,
          title: track.track.title,
          audioTxId: track.track.arweave_tx_id_lossless_audio || undefined,
          audioIpfsHash: track.track.ipfs_hash_audio || undefined,
          inputFormat: getInputFormatFromMime(track.track.mime_type),
          metadata: {
            title: track.track.title,
            artist: artist,
            track: track.order.toString(),
            album: result.data.releases[0].title,
            year: extractYearFromTimestamp(
              result.data.releases[0].release_date,
            ),
            label: label || "",
          },
        };
      }),
      inputFormat: getInputFormatFromMime(
        result.data.releases[0].tracks[0].track.mime_type,
      ),
    };

    return returnData;
  } catch (error) {
    console.error(error);
    throw new Error(
      `Failed to fetch release from catalog API: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};
