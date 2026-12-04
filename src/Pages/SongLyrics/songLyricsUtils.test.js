import "@testing-library/jest-dom";
import { render } from "@testing-library/react";
import {
  buildUniqueSlug,
  formatServiceDate,
  renderFormattedLyrics,
  slugifyFolderName,
} from "./songLyricsUtils";

describe("songLyricsUtils", () => {
  test("slugifyFolderName creates clean URL-friendly slugs", () => {
    expect(slugifyFolderName("Youth Group")).toBe("youth-group");
    expect(slugifyFolderName("Master's Bible Study!")).toBe("masters-bible-study");
    expect(slugifyFolderName("   ")).toBe("ministry");
  });

  test("buildUniqueSlug avoids collisions with existing slugs", () => {
    expect(buildUniqueSlug("Youth Group", ["sunday-morning"])).toBe("youth-group");
    expect(buildUniqueSlug("Youth Group", ["youth-group"])).toBe("youth-group-2");
    expect(buildUniqueSlug("Youth Group", ["youth-group", "youth-group-2"])).toBe("youth-group-3");
  });

  test("formatServiceDate formats YYYY-MM-DD without UTC timezone shift", () => {
    expect(formatServiceDate("2026-12-06")).toBe("December 6, 2026");
    expect(formatServiceDate("2026-12-06", { shortMonth: true })).toBe("Dec 6, 2026");
    expect(formatServiceDate("2026-12-06", { includeWeekday: true })).toBe(
      "Sunday, December 6, 2026"
    );
  });

  test("renderFormattedLyrics formats bracketed sections, spacers, and lyric lines", () => {
    const { container } = render(
      <div>{renderFormattedLyrics("[Verse 1]\nAmazing grace\n\n[Chorus]\nHow sweet the sound")}</div>
    );

    const sections = container.querySelectorAll(".sl-lyrics-section-label");
    const lines = container.querySelectorAll(".sl-lyrics-line");
    const spacers = container.querySelectorAll(".sl-lyrics-spacer");

    expect(sections).toHaveLength(2);
    expect(sections[0]).toHaveTextContent("[Verse 1]");
    expect(sections[1]).toHaveTextContent("[Chorus]");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent("Amazing grace");
    expect(lines[1]).toHaveTextContent("How sweet the sound");
    expect(spacers).toHaveLength(1);
  });
});
