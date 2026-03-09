import { describe, expect, it, test } from "bun:test";
import type {
  InputFormatAudio,
  InputFormatImage,
  OutputFormatAudio,
  OutputFormatImage,
} from "../src/types/types";
import {
  getFileExtensionAudio,
  getFileExtensionImage,
} from "../src/utils/fileUtils";

describe("fileUtils", () => {
  it("ensures getFileExtensionAudio returns correct extensions", () => {
    const formats: (InputFormatAudio | OutputFormatAudio)[] = [
      "wav",
      "flac",
      "aiff",
      "mp3",
      "mp4",
      "ogg",
    ];
    const expectedExtensions = [
      ".wav",
      ".flac",
      ".aiff",
      ".mp3",
      ".m4a",
      ".ogg",
    ];

    formats.forEach((format, index) => {
      expect(getFileExtensionAudio(format)).toBe(expectedExtensions[index]);
    });
  });

  it("ensures getFileExtensionImage returns correct extensions", () => {
    const formats: (InputFormatImage | OutputFormatImage)[] = ["jpg", "png"];
    const expectedExtensions = [".jpg", ".png"];

    formats.forEach((format, index) => {
      expect(getFileExtensionImage(format)).toBe(expectedExtensions[index]);
    });
  });

  it("checks if getFileExtensionImage throws error for unsupported format", () => {
    expect(() =>
      getFileExtensionImage("unsupported" as InputFormatImage),
    ).toThrow("Unsupported format: unsupported");
  });

  it("checks if getFileExtensionAudio throws error for unsupported format", () => {
    expect(() =>
      getFileExtensionAudio("unsupported" as InputFormatAudio),
    ).toThrow("Unsupported format: unsupported");
  });
});
