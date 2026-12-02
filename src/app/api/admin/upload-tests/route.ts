
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { tests, questions, testPlanAccess } from "@/db/schema";
import { eq, and } from "drizzle-orm";

function checkAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

function normDiff(d: string | undefined): string {
  return (d || "medium").toLowerCase();
}

function getPaperNumber(paper: any, fallback: number): string {
  return String(
    paper.paper_number ??
    paper.paperNumber ??
    paper.number ??
    fallback
  ).padStart(2, "0");
}

function getPaperSubject(paper: any): string {
  if (paper.subject) return String(paper.subject);
  if (paper.title) {
    const match = String(paper.title).match(/^(.+?)\s+(?:Mini|Full|Model|Mock|Test|Paper)/i);
    if (match?.[1]) return match[1].trim();
  }
  return "Test";
}

function isOldUploadFormat(paper: any): boolean {
  return (
    paper.paper_number !== undefined ||
    paper.subject !== undefined ||
    paper.total_questions !== undefined ||
    paper.time_allowed_minutes !== undefined
  );
}

function getQuestionPaperId(q: any): string | null {
  const id = q.testId ?? q.test_id ?? q.paperId ?? q.paper_id;
  return id === undefined || id === null ? null : String(id);
}

function buildQuestionsByPaperId(flatQuestions: any[]): Map<string, any[]> {
  const map = new Map<string, any[]>();
  for (const q of flatQuestions) {
    const paperId = getQuestionPaperId(q);
    if (!paperId) continue;
    const list = map.get(paperId) ?? [];
    list.push(q);
    map.set(paperId, list);
  }
  return map;
}

function getQuestionsForPaper(paper: any, flatQuestionsByPaperId: Map<string, any[]>): any[] {
  if (Array.isArray(paper.questions)) return paper.questions;
  const paperIds = [paper.id, paper.testId, paper.paperId, paper.paper_number, paper.paperNumber]
    .filter((id) => id !== undefined && id !== null)
    .map((id) => String(id));

  for (const id of paperIds) {
    const qs = flatQuestionsByPaperId.get(id);
    if (qs) return qs;
  }

  return [];
}

function nullableSubjectId(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeQuestion(q: any, testId: number, paperSubjectId: number | null) {
  return {
    testId,
    subjectId: nullableSubjectId(q.subjectId ?? q.subject_id) ?? paperSubjectId,
    questionNo: q.question_number ?? q.questionNo ?? 0,
    questionText: q.question ?? q.questionText ?? "",
    optionA: q.options?.A ?? q.optionA ?? "",
    optionB: q.options?.B ?? q.optionB ?? "",
    optionC: q.options?.C ?? q.optionC ?? "",
    optionD: q.options?.D ?? q.optionD ?? "",
    correctOption: String(q.correct_answer ?? q.correctOption ?? "A").toUpperCase().slice(0, 1),
    solution: q.solution ?? null,
    topic: q.unit ?? q.topic ?? null,
    difficulty: normDiff(q.difficulty),
    imageUrl: q.image_url ?? q.imageUrl ?? null,
  };
}

async function insertQuestionsForTest(testId: number, qs: any[], paperSubjectId: number | null) {
  if (qs.length === 0) return 0;
  await db.insert(questions).values(qs.map((q) => normalizeQuestion(q, testId, paperSubjectId)));
  return qs.length;
}

export async function POST(req: NextRequest) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { papers, config } = body;
  if (!Array.isArray(papers) || !config) {
    return NextResponse.json({ error: "Missing papers or config" }, { status: 400 });
  }
  const flatQuestionsByPaperId = buildQuestionsByPaperId(
    Array.isArray(body.questions) ? body.questions : []
  );

  const {
    branchIds = ["CME"],
    testType = "mock",
    subjectId = null,
    planAccess = ["free"],
    year = new Date().getFullYear(),
    titlePrefix = null,
    skipDuplicates = true,
    overrideTestType = false,
  } = config;

  let testsCreated = 0;
  let testsSkipped = 0;
  let questionsCreated = 0;
  const errors: string[] = [];

  for (const branchId of branchIds as string[]) {
    for (let paperIndex = 0; paperIndex < papers.length; paperIndex++) {
      const paper = papers[paperIndex];
      const oldFormat = isOldUploadFormat(paper);
      const paperNumber = getPaperNumber(paper, paperIndex + 1);
      const paperSubject = getPaperSubject(paper);
      const resolvedSubjectId = nullableSubjectId(subjectId ?? paper.subjectId);
      const title = titlePrefix
        ? `${titlePrefix} ${oldFormat ? paper.paper_number : paperNumber}`
        : oldFormat
          ? `${paper.subject || "Test"} Model Paper ${paper.paper_number} — AP ECET ${year}`
          : paper.title || `${paperSubject} Model Paper ${paperNumber} - AP ECET ${year}`;

      try {
        if (skipDuplicates) {
          const existing = await db
            .select({ id: tests.id })
            .from(tests)
            .where(and(eq(tests.title, title), eq(tests.branchId, branchId)))
            .limit(1);
          if (existing.length > 0) {
            testsSkipped++;
            const qs = getQuestionsForPaper(paper, flatQuestionsByPaperId);
            if (qs.length > 0) {
              const existingQuestions = await db
                .select({ id: questions.id })
                .from(questions)
                .where(eq(questions.testId, existing[0].id))
                .limit(1);

              if (existingQuestions.length === 0) {
                questionsCreated += await insertQuestionsForTest(existing[0].id, qs, resolvedSubjectId);
              }
            }
            continue;
          }
        }

        const [newTest] = await db.insert(tests).values({
          title,
          branchId,
          subjectId: resolvedSubjectId,
          testType: (config.overrideTestType || oldFormat) ? testType : paper.testType ?? testType,
          difficulty: oldFormat ? "mixed" : normDiff(paper.difficulty || "mixed"),
          totalQuestions: oldFormat
            ? paper.total_questions ?? paper.questions?.length ?? 25
            : paper.totalQuestions ?? paper.total_questions ?? paper.questions?.length ?? 25,
          durationMinutes: oldFormat
            ? paper.time_allowed_minutes ?? 30
            : paper.durationMinutes ?? paper.time_allowed_minutes ?? 30,
          year: oldFormat ? year : paper.year ?? year,
          tags: oldFormat
            ? [(paper.subject || "chemistry").toLowerCase(), "common", "model", "ap-ecet"]
            : Array.isArray(paper.tags) ? paper.tags : [paperSubject.toLowerCase(), "common", "model", "ap-ecet"],
          isActive: oldFormat ? true : paper.isActive ?? true,
        }).returning({ id: tests.id });

        const testId = newTest.id;

        if ((planAccess as string[]).length > 0) {
          await db.insert(testPlanAccess)
            .values((planAccess as string[]).map((p) => ({ testId, planType: p })))
            .onConflictDoNothing();
        }

        const qs = getQuestionsForPaper(paper, flatQuestionsByPaperId);
        questionsCreated += await insertQuestionsForTest(testId, qs, resolvedSubjectId);

        testsCreated++;
      } catch (err: any) {
        errors.push(`Branch ${branchId} Paper ${paperNumber}: ${err.message}`);
      }
    }
  }

  return NextResponse.json({
    success: true,
    testsCreated,
    testsSkipped,
    questionsCreated,
    errors: errors.slice(0, 20),
  });
}
