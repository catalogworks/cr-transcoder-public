import { describe, expect, it, mock, test } from "bun:test";
import { getReleaseForDownloadQuery } from "../src/queries/getReleaseForDownload";
import { getTrackForDownloadQuery } from "../src/queries/getTrackForDownload";

describe("getReleaseArtistAndLabel returns correct artist and label", () => {
  it("should return artist and label for a release with a label", async () => {
    const releaseId = "dee94018-b7ce-492d-b498-8f23844cfe08";
    const expectedArtistName = "Izapa";
    const expectedLabelName = "Dance Data";

    const release = await getReleaseForDownloadQuery(releaseId);

    expect(release.metadata).toHaveProperty("artist", expectedArtistName);
    expect(release.metadata).toHaveProperty("label", expectedLabelName);

    // iterate over the tracks and check that the artist and label are correct
    for (const track of release.tracks) {
      expect(track.metadata).toHaveProperty("artist", expectedArtistName);
      expect(track.metadata).toHaveProperty("label", expectedLabelName);
    }
  });

  it("should return artist and label for a release with a label name set but not released via label", async () => {
    const releaseId = "8e8e3d3b-cb44-4f49-bd1a-4b346758b7c9";
    const expectedArtistName = "COMPUTER DATA";
    const expectedLabelName = "pure bread records";

    const release = await getReleaseForDownloadQuery(releaseId);
    console.log(release);

    expect(release.metadata).toHaveProperty("artist", expectedArtistName);
    expect(release.metadata).toHaveProperty("label", expectedLabelName);

    // iterate over the tracks and check that the artist and label are correct
    for (const track of release.tracks) {
      expect(track.metadata).toHaveProperty("artist", expectedArtistName);
      expect(track.metadata).toHaveProperty("label", expectedLabelName);
    }
  });
});

describe("getTrackArtistAndLabel returns correct artist and label", () => {
  it("should return artist and label for a track with a label", async () => {
    const trackId = "7a4231d8-24e6-42a6-8619-7a578664c158";
    const expectedArtistName = "Izapa";
    const expectedLabelName = "Dance Data";

    const track = await getTrackForDownloadQuery(trackId);

    expect(track.metadata).toHaveProperty("artist", expectedArtistName);
    expect(track.metadata).toHaveProperty("label", expectedLabelName);
  });

  it("should return artist and label for a track with a label name set but not released via label", async () => {
    const trackId = "1c8f3933-9bb1-4e73-a3dd-30c3fb2569c4";
    const expectedArtistName = "COMPUTER DATA";
    const expectedLabelName = "pure bread records";

    const track = await getTrackForDownloadQuery(trackId);

    expect(track.metadata).toHaveProperty("artist", expectedArtistName);
    expect(track.metadata).toHaveProperty("label", expectedLabelName);
  });
});
