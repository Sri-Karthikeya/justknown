export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { NextRequest, NextResponse } from "next/server";
import { and, asc, count, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { learningPathProgress, learningPathQuestions, learningPaths, subjects, syllabusChapters } from "@/db/schema";
import { adminDb } from "@/lib/firebase-admin";
import { getEntitlement } from "@/lib/entitlement";
import { isChapterComplete } from "@/lib/chapter-completion";
import { LEARNING_PATH_HEADERS, plusEntitled, requireLearningUser } from "@/lib/learning-path-api";
import { apiError } from "@/lib/api-errors";
import type { Branch } from "@/types";

const VALID_BRANCHES = new Set<Branch>(["CME", "ECE", "EEE", "MECH", "CIVIL"]);

export async function GET(req: NextRequest) {
  const auth = await requireLearningUser(req);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(req.url);
    const requestedBranch = url.searchParams.get("branch");
    if (requestedBranch && !VALID_BRANCHES.has(requestedBranch as Branch)) {
      return apiError(400, "invalid_input", "Invalid branch", LEARNING_PATH_HEADERS);
    }
    const [profileSnap, entitlement] = await Promise.all([
      adminDb.ref(`2027users/${auth.uid}/profile`).get(),
      getEntitlement(auth.uid),
    ]);
    const profileBranch = profileSnap.val()?.branch;
    const branch = (requestedBranch || (VALID_BRANCHES.has(profileBranch) ? profileBranch : "CME")) as Branch;

    const paths = await db.select({
      id: learningPaths.id,
      chapterId: learningPaths.chapterId,
      topicId: learningPaths.topicId,
      title: learningPaths.title,
      position: learningPaths.position,
      estMinutes: learningPaths.estMinutes,
      isFreePreview: learningPaths.isFreePreview,
      chapterName: syllabusChapters.name,
      chapterNo: syllabusChapters.chapterNo,
      subjectId: subjects.id,
      subjectName: subjects.name,
    }).from(learningPaths)
      .innerJoin(syllabusChapters, eq(learningPaths.chapterId, syllabusChapters.id))
      .innerJoin(subjects, eq(syllabusChapters.subjectId, subjects.id))
      .where(and(
        eq(learningPaths.status, "published"),
        eq(syllabusChapters.isActive, true),
        or(eq(subjects.isCommon, true), eq(subjects.branchId, branch)),
      ))
      .orderBy(asc(subjects.name), asc(syllabusChapters.chapterNo), asc(learningPaths.position), asc(learningPaths.id));

    const pathIds = paths.map((path) => path.id);
    const [questionCounts, progressRows] = pathIds.length
      ? await Promise.all([
          db.select({ pathId: learningPathQuestions.pathId, count: count() })
            .from(learningPathQuestions)
            .where(and(inArray(learningPathQuestions.pathId, pathIds), eq(learningPathQuestions.isActive, true)))
            .groupBy(learningPathQuestions.pathId),
          db.select({ pathId: learningPathProgress.pathId, quizAttempts: learningPathProgress.quizAttempts, completedAt: learningPathProgress.completedAt })
            .from(learningPathProgress)
            .where(and(eq(learningPathProgress.uid, auth.uid), inArray(learningPathProgress.pathId, pathIds))),
        ])
      : [[], []];

    const questionCountByPath = new Map(questionCounts.map((row) => [row.pathId, Number(row.count)]));
    const progressByPath = new Map(progressRows.map((row) => [row.pathId, row]));
    const chapterRows = new Map<number, typeof paths>();
    for (const path of paths) {
      const chapterPaths = chapterRows.get(path.chapterId) ?? [];
      chapterPaths.push(path);
      chapterRows.set(path.chapterId, chapterPaths);
    }

    const subjectMap = new Map<number, { id: number; name: string; chapters: Array<Record<string, unknown>> }>();
    for (const [chapterId, chapterPaths] of chapterRows) {
      const first = chapterPaths[0];
      const completedPathIds = new Set(chapterPaths
        .filter((path) => progressByPath.get(path.id)?.completedAt != null)
        .map((path) => path.id));
      const chapters = subjectMap.get(first.subjectId) ?? { id: first.subjectId, name: first.subjectName, chapters: [] };
      chapters.chapters.push({
        chapterId,
        chapterName: first.chapterName,
        chapterNo: first.chapterNo,
        topicsTotal: chapterPaths.length,
        topicsCompleted: completedPathIds.size,
        completed: isChapterComplete(chapterPaths.map((path) => path.id), completedPathIds),
        paths: chapterPaths.map((path) => {
          const progress = progressByPath.get(path.id);
          const status = progress?.completedAt
            ? "completed"
            : progress && progress.quizAttempts > 0
              ? "in_progress"
              : "not_started";
          return {
            pathId: path.id,
            topicId: path.topicId,
            title: path.title,
            position: path.position,
            estMinutes: path.estMinutes,
            quizCount: questionCountByPath.get(path.id) ?? 0,
            isFreePreview: path.isFreePreview,
            locked: !(plusEntitled(entitlement.effectivePlan) || path.isFreePreview),
            status,
          };
        }),
      });
      subjectMap.set(first.subjectId, chapters);
    }

    const subjectsOut = Array.from(subjectMap.values()).map((subject) => ({
      ...subject,
      chapters: subject.chapters.sort((a, b) => {
        const chapterA = a as { chapterNo: number | null; chapterId: number };
        const chapterB = b as { chapterNo: number | null; chapterId: number };
        return (chapterA.chapterNo ?? 0) - (chapterB.chapterNo ?? 0) || chapterA.chapterId - chapterB.chapterId;
      }),
    }));

    return NextResponse.json({
      entitled: plusEntitled(entitlement.effectivePlan),
      trial: { active: entitlement.trial.active, expiresAt: entitlement.trial.expiresAt },
      subjects: subjectsOut,
    }, { headers: LEARNING_PATH_HEADERS });
  } catch (error) {
    console.error("GET /api/learning-paths:", error);
    return apiError(500, "server_error", "Failed to load learning paths", LEARNING_PATH_HEADERS);
  }
}
