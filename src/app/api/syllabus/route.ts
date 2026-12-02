export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { branches, subjects, syllabusChapters, syllabusTopics } from "@/db/schema";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const branchFilter = searchParams.get("branch");

    const [branchRows, subjectRows, chapterRows, topicRows] = await Promise.all([
      db.select().from(branches),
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

    const relevantSubjects = subjectRows.filter(
      (s) => !branchFilter || s.isCommon || s.branchId === branchFilter
    );

    const subjectsOut = relevantSubjects.map((s) => ({
      id: s.id,
      name: s.name,
      branchId: s.branchId,
      isCommon: s.isCommon,
      chapters: (chaptersBySubject.get(s.id) || []).map((c) => ({
        id: c.id,
        name: c.name,
        chapterNo: c.chapterNo,
        description: c.description,
        topics: (topicsByChapter.get(c.id) || []).map((t) => ({
          id: t.id,
          name: t.name,
          topicNo: t.topicNo,
          description: t.description,
        })),
      })),
    }));

    return NextResponse.json({ branches: branchRows, subjects: subjectsOut });
  } catch (err) {
    console.error("/api/syllabus:", err);
    return NextResponse.json(
      { branches: [], subjects: [], error: "Failed to load syllabus" },
      { status: 500 }
    );
  }
}