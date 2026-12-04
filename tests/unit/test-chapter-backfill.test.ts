import { describe, expect, it } from "vitest";
import { findBackfillChapter, normalizeChapterTopic } from "@/lib/test-chapter-backfill";
import { includePlusAccessForBasic, parsePositiveQueryId, parseTestTypeExclusions } from "@/lib/test-list-filters";

describe("test chapter backfill matching", () => {
  const chapters = [
    { id: 10, subjectId: 1, name: "Digital Electronics" },
    { id: 11, subjectId: 2, name: "Digital Electronics" },
  ];

  it("normalizes case and repeated whitespace before matching within the subject", () => {
    expect(normalizeChapterTopic("  DIGITAL   Electronics ")).toBe("digital electronics");
    expect(findBackfillChapter([" Digital   Electronics", "DIGITAL ELECTRONICS "], 1, chapters)).toBe(10);
  });

  it("requires exactly one topic and one matching chapter", () => {
    expect(findBackfillChapter(["Digital Electronics", "Logic Gates"], 1, chapters)).toBeNull();
    expect(findBackfillChapter(["Digital Electronics"], 3, chapters)).toBeNull();
    expect(findBackfillChapter(["Digital Electronics"], null, chapters)).toBeNull();
    expect(findBackfillChapter(["Digital Electronics"], 2, chapters)).toBe(11);
    expect(findBackfillChapter(["Digital Electronics"], 1, [
      ...chapters,
      { id: 12, subjectId: 1, name: "Digital Electronics" },
    ])).toBeNull();
  });

  it("ignores empty topic values when determining distinct topics", () => {
    expect(findBackfillChapter([null, "  ", "Digital Electronics"], 1, chapters)).toBe(10);
    expect(findBackfillChapter([null, "  "], 1, chapters)).toBeNull();
  });
});

describe("test list filter parsing", () => {
  it("accepts only known test types from an exclusion list", () => {
    expect(parseTestTypeExclusions("pyq, daily,unknown,PYQ,,weekly")).toEqual(["pyq", "daily", "weekly"]);
    expect(parseTestTypeExclusions(null)).toEqual([]);
  });

  it("adds Plus when uploads grant Basic while preserving other plan choices", () => {
    expect(includePlusAccessForBasic(["basic", "pro", "basic"])).toEqual(["basic", "pro", "plus"]);
    expect(includePlusAccessForBasic(["pro"])).toEqual(["pro"]);
  });

  it("accepts only positive safe integer query ids", () => {
    expect(parsePositiveQueryId(null)).toBeNull();
    expect(parsePositiveQueryId("12")).toBe(12);
    expect(parsePositiveQueryId("0")).toBe("invalid");
    expect(parsePositiveQueryId("1.5")).toBe("invalid");
    expect(parsePositiveQueryId("9007199254740992")).toBe("invalid");
  });
});
