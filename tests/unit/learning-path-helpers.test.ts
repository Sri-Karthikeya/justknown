import { describe, expect, it } from "vitest";
import { isChapterComplete } from "../../src/lib/chapter-completion";
import { createPathSchema, importLearningPathsSchema, isForeignKeyViolation } from "../../src/lib/admin-learning-paths";
import { renderLearningMarkdown } from "../../src/lib/markdown";
import { parseYouTubeVideoId, youtubeWatchUrl } from "../../src/lib/youtube";
import { completionMissing, gradeLearningQuiz, isAttemptSubmittable } from "../../src/lib/learning-progress-core";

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

  it("does not complete a three-path chapter after only one path is done", () => {
    expect(isChapterComplete([1, 2, 3], new Set([1]))).toBe(false);
  });

  it("ignores completed paths that are no longer published", () => {
    expect(isChapterComplete([1, 2], new Set([1, 2, 99]))).toBe(true);
  });

  it("completes a single-unit chapter when its only path is done", () => {
    expect(isChapterComplete([12], new Set([12]))).toBe(true);
  });
});

describe("admin learning path validation", () => {
  const questions = [1, 2, 3].map((index) => ({
    questionText: `Question number ${index}?`,
    options: ["Option A", "Option B", "Option C", "Option D"],
    correctOption: "A" as const,
  }));

  it("accepts a single-unit chapter import and defaults it to dry-run", () => {
    const parsed = importLearningPathsSchema.parse({
      chapterId: 13,
      paths: [{ topicId: null, position: 1, title: "A single unit", bodyMd: "Lesson body", questions }],
    });
    expect(parsed.dryRun).toBe(true);
    expect(parsed.paths[0].topicId).toBeNull();
  });

  it("rejects a chapter that mixes a single-unit path and topic paths", () => {
    const result = importLearningPathsSchema.safeParse({
      chapterId: 13,
      paths: [
        { topicId: null, position: 1, title: "A single unit", bodyMd: "Lesson body", questions },
        { topicId: 31, position: 2, title: "A topic unit", bodyMd: "Lesson body", questions },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("normalizes a YouTube URL to the stored video ID", () => {
    const parsed = createPathSchema.parse({
      chapterId: 12,
      topicId: 31,
      title: "A valid learning path",
      videoId: "https://www.youtube.com/watch?v=abcdefghijk",
    });
    expect(parsed.videoId).toBe("abcdefghijk");
  });

  it("rejects invalid YouTube URLs and unknown request fields", () => {
    expect(createPathSchema.safeParse({
      chapterId: 12, topicId: 31, title: "A valid learning path", videoId: "https://youtube.com.evil.test/watch?v=abcdefghijk",
    }).success).toBe(false);
    expect(createPathSchema.safeParse({ chapterId: 12, topicId: null, title: "A valid learning path", plan: "plus" }).success).toBe(false);
  });

  it("recognizes nested PostgreSQL foreign-key errors", () => {
    expect(isForeignKeyViolation({ cause: { code: "23503" } })).toBe(true);
    expect(isForeignKeyViolation({ code: "23505" })).toBe(false);
  });
});

describe("learning quiz and completion rules", () => {
  it("grades only submitted choices and treats unanswered questions as incorrect", () => {
    const graded = gradeLearningQuiz(
      [5, 9, 12],
      new Map([
        [5, { id: 5, correctOption: "B" as const, solution: "First" }],
        [9, { id: 9, correctOption: "A" as const, solution: null }],
        [12, { id: 12, correctOption: "D" as const, solution: "Last" }],
      ]),
      { "5": "B", "9": "C" },
    );
    expect(graded.score).toBe(1);
    expect(graded.total).toBe(3);
    expect(graded.results[2]).toMatchObject({ questionId: 12, chosen: null, correct: false });
  });

  it("allows an attempt to be submitted only once and before expiry", () => {
    const now = 1_800_000_000_000;
    expect(isAttemptSubmittable(null, now + 1, now)).toBe(true);
    expect(isAttemptSubmittable(now, now + 1, now)).toBe(false);
    expect(isAttemptSubmittable(null, now, now)).toBe(false);
  });

  it("requires a quiz and the configured best-score percentage before completion", () => {
    expect(completionMissing(null, null, null, 0)).toBe("quiz");
    expect(completionMissing(1, 2, 4, 60)).toBe("quiz_score");
    expect(completionMissing(1, 3, 4, 75)).toBeNull();
  });
});
