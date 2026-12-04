export function normalizeChapterTopic(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export interface BackfillChapter {
  id: number;
  subjectId: number;
  name: string;
}

export function findBackfillChapter(
  topics: Array<string | null | undefined>,
  subjectId: number | null,
  chapters: BackfillChapter[],
): number | null {
  if (subjectId === null) return null;
  const distinctTopics = new Set(topics.map(normalizeChapterTopic).filter(Boolean));
  if (distinctTopics.size !== 1) return null;

  const [topic] = distinctTopics;
  const matchingChapters = chapters.filter(
    (chapter) => chapter.subjectId === subjectId && normalizeChapterTopic(chapter.name) === topic,
  );
  return matchingChapters.length === 1 ? matchingChapters[0].id : null;
}
