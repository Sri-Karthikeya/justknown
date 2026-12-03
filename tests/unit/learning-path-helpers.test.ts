import { describe, expect, it } from "vitest";
import { isChapterComplete } from "../../src/lib/chapter-completion";
import { renderLearningMarkdown } from "../../src/lib/markdown";
import { parseYouTubeVideoId, youtubeWatchUrl } from "../../src/lib/youtube";

describe("parseYouTubeVideoId", () => {
  it.each([
    ["raw id", "abcdefghijk", "abcdefghijk"],
    ["watch URL", "https://www.youtube.com/watch?v=abcdefghijk&t=12", "abcdefghijk"],
    ["short URL", "https://youtu.be/abcdefghijk", "abcdefghijk"],
    ["shorts URL", "https://m.youtube.com/shorts/abcdefghijk", "abcdefghijk"],
  ])("accepts %s", (_label, input, expected) => {
    expect(parseYouTubeVideoId(input)).toBe(expected);
  });

  it.each([
    "http://youtu.be/abcdefghijk",
    "https://youtube.com.evil.test/watch?v=abcdefghijk",
    "javascript:abcdefghijk",
    "https://youtube.com/watch?v=short",
    "abcdefghij!",
  ])("rejects unsafe or invalid input %s", (input) => {
    expect(parseYouTubeVideoId(input)).toBeNull();
  });

  it("builds a watch URL and floors a valid start time", () => {
    expect(youtubeWatchUrl("abcdefghijk", 12.8)).toBe("https://www.youtube.com/watch?v=abcdefghijk&t=12s");
  });
});

describe("renderLearningMarkdown", () => {
  it("renders supported markdown and forces safe external links", () => {
    const html = renderLearningMarkdown("### Heading\n\n**Bold** [safe](https://example.com/page)");

    expect(html).toContain("<h3>Heading</h3>");
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).toContain('href="https://example.com/page"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });

  it("strips images, classes, styles, embedded HTML and unsafe links", () => {
    const html = renderLearningMarkdown(
      '<p class="x" style="color:red">Text <img src="https://example.com/x.png"></p>\n\n[bad](javascript:alert(1)) <script>alert(1)</script>',
    );

    expect(html).toContain("Text");
    expect(html).not.toMatch(/<img|class=|style=|<script|javascript:/i);
  });

  it("caps input at 8000 characters", () => {
    const html = renderLearningMarkdown(`${"a".repeat(8000)}<script>alert(1)</script>`);
    expect(html).not.toContain("alert(1)");
  });
});

describe("isChapterComplete", () => {
  it("does not complete a chapter with no published paths", () => {
    expect(isChapterComplete([], new Set())).toBe(false);
  });

  it("requires every published path to be completed", () => {
    expect(isChapterComplete([1, 2, 3], new Set([1, 2]))).toBe(false);
    expect(isChapterComplete([1, 2, 3], new Set([1, 2, 3]))).toBe(true);
  });

  it("ignores completed paths that are no longer published", () => {
    expect(isChapterComplete([1, 2], new Set([1, 2, 99]))).toBe(true);
  });

  it("completes a single-unit chapter when its only path is done", () => {
    expect(isChapterComplete([12], new Set([12]))).toBe(true);
  });
});
