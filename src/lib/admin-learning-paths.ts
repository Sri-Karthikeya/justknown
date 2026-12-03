import { z } from "zod";
import { parseYouTubeVideoId } from "@/lib/youtube";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const videoIdSchema = z.string().trim().max(500).nullable().optional().transform((value, ctx) => {
  if (value == null || value === "") return null;
  const id = parseYouTubeVideoId(value);
  if (!id) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "videoId must be a valid HTTPS YouTube URL or video ID" });
    return z.NEVER;
  }
  return id;
});

export const pathMetaSchema = z.object({
  position: z.number().int().min(1).max(100).optional(),
  title: z.string().trim().min(3).max(200).optional(),
  summary: optionalText(500),
  estMinutes: z.number().int().min(0).max(600).optional(),
  bodyMd: z.string().min(1).max(8000).optional(),
  keyPoints: z.array(z.string().trim().min(1).max(200)).max(8).optional(),
  videoId: videoIdSchema,
  videoTitle: optionalText(200),
  videoChannel: optionalText(120),
  videoMinutes: z.number().int().min(1).max(600).nullable().optional(),
  videoLanguage: z.enum(["en", "te", "hi", "other"]).nullable().optional(),
  videoStartSeconds: z.number().int().min(0).max(36000).nullable().optional(),
  isFreePreview: z.boolean().optional(),
  minQuizPercent: z.number().int().min(0).max(100).optional(),
}).strict();

export const createPathSchema = z.object({
  chapterId: z.number().int().positive(),
  topicId: z.number().int().positive().nullable(),
  ...pathMetaSchema.shape,
  title: z.string().trim().min(3).max(200),
}).strict();

export const pathQuestionSchema = z.object({
  questionText: z.string().trim().min(5).max(1000),
  options: z.array(z.string().trim().min(1).max(300)).length(4),
  correctOption: z.enum(["A", "B", "C", "D"]),
  solution: z.string().max(1500).nullable().optional(),
  isActive: z.boolean().optional(),
}).strict();

export const replaceQuestionsSchema = z.object({
  questions: z.array(pathQuestionSchema).max(5),
}).strict();

export const importPathSchema = z.object({
  topicId: z.number().int().positive().nullable(),
  position: z.number().int().min(1).max(100),
  title: z.string().trim().min(3).max(200),
  summary: optionalText(500),
  estMinutes: z.number().int().min(0).max(600).optional().default(0),
  bodyMd: z.string().min(1).max(8000),
  keyPoints: z.array(z.string().trim().min(1).max(200)).max(8).optional().default([]),
  video: z.object({
    url: z.string().trim().max(500),
    title: optionalText(200),
    channel: optionalText(120),
    minutes: z.number().int().min(1).max(600).nullable().optional(),
    language: z.enum(["en", "te", "hi", "other"]).nullable().optional(),
    startSeconds: z.number().int().min(0).max(36000).nullable().optional(),
  }).strict().nullable().optional(),
  isFreePreview: z.boolean().optional().default(false),
  minQuizPercent: z.number().int().min(0).max(100).optional().default(0),
  questions: z.array(pathQuestionSchema).min(3).max(5),
}).strict().superRefine((path, ctx) => {
  if (path.video && !parseYouTubeVideoId(path.video.url)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["video", "url"], message: "Invalid YouTube URL or video ID" });
  }
  if (path.questions.filter((question) => question.isActive !== false).length < 3) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["questions"], message: "At least 3 questions must be active" });
  }
});

export const importLearningPathsSchema = z.object({
  chapterId: z.number().int().positive(),
  paths: z.array(importPathSchema).min(1).max(30),
  dryRun: z.boolean().optional().default(true),
}).strict().superRefine((data, ctx) => {
  const topics = new Set<string>();
  for (const [index, path] of data.paths.entries()) {
    const key = path.topicId === null ? "single" : `topic:${path.topicId}`;
    if (topics.has(key)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["paths", index, "topicId"], message: "Duplicate topic path" });
    }
    topics.add(key);
    if (path.topicId === null && data.paths.length > 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["paths", index, "topicId"], message: "A single-unit chapter cannot have multiple paths" });
    }
  }
  if (data.paths.some((path) => path.topicId === null) && data.paths.some((path) => path.topicId !== null)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["paths"], message: "A chapter cannot mix single-unit and topic paths" });
  }
});

export function pathValuesToInsert(data: z.input<typeof createPathSchema>) {
  return {
    chapterId: data.chapterId,
    topicId: data.topicId,
    position: data.position ?? 1,
    title: data.title,
    summary: data.summary ?? null,
    estMinutes: data.estMinutes ?? 0,
    bodyMd: data.bodyMd ?? "",
    keyPoints: data.keyPoints ?? [],
    videoId: data.videoId ?? null,
    videoTitle: data.videoTitle ?? null,
    videoChannel: data.videoChannel ?? null,
    videoMinutes: data.videoMinutes ?? null,
    videoLanguage: data.videoLanguage ?? null,
    videoStartSeconds: data.videoStartSeconds ?? null,
    isFreePreview: data.isFreePreview ?? false,
    minQuizPercent: data.minQuizPercent ?? 0,
  };
}

export function isForeignKeyViolation(error: unknown, seen = new Set<object>()): boolean {
  if (!error || typeof error !== "object" || seen.has(error)) return false;
  seen.add(error);
  const candidate = error as { code?: unknown; cause?: unknown };
  if (candidate.code === "23503") return true;
  return isForeignKeyViolation(candidate.cause, seen);
}
