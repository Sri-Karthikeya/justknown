import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { subjects, syllabusChapters, syllabusTopics } from "@/db/schema";
import SyllabusClient, { type SyllabusSubject } from "./SyllabusClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// No metadata/JSON-LD here on purpose — this page requires login (see
// SyllabusClient's auth guard), so there's nothing for search engines or
// guests to index.

async function getSyllabus(): Promise<{ subjects: SyllabusSubject[] }> {
  const [subjectRows, chapterRows, topicRows] = await Promise.all([
    db.select().from(subjects),
    db
      .select()
      .from(syllabusChapters)
      .where(eq(syllabusChapters.isActive, true))
      .orderBy(asc(syllabusChapters.chapterNo), asc(syllabusChapters.id)),
    db
      .select()
      .from(syllabusTopics)
      .where(eq(syllabusTopics.isActive, true))
      .orderBy(asc(syllabusTopics.topicNo), asc(syllabusTopics.id)),
  ]);

  const topicsByChapter = new Map<number, typeof topicRows>();
  for (const t of topicRows) {
    const list = topicsByChapter.get(t.chapterId) || [];
    list.push(t);
    topicsByChapter.set(t.chapterId, list);
  }

  const chaptersBySubject = new Map<number, typeof chapterRows>();
  for (const ch of chapterRows) {
    const list = chaptersBySubject.get(ch.subjectId) || [];
    list.push(ch);
    chaptersBySubject.set(ch.subjectId, list);
  }

  const subjectsOut: SyllabusSubject[] = subjectRows.map((s) => ({
    id: s.id,
    name: s.name,
    branchId: s.branchId?.trim().toUpperCase() || null,
    isCommon: !!s.isCommon,
    chapters: (chaptersBySubject.get(s.id) || []).map((c) => ({
      id: c.id,
      name: c.name,
      chapterNo: c.chapterNo ?? 0,
      description: c.description,
      topics: (topicsByChapter.get(c.id) || []).map((t) => ({
        id: t.id,
        name: t.name,
        topicNo: t.topicNo ?? 0,
        description: t.description,
      })),
    })),
  }));

  return { subjects: subjectsOut };
}

export default async function SyllabusPage() {
  const { subjects: subjectRows } = await getSyllabus();
  return <SyllabusClient subjects={subjectRows} />;
}
