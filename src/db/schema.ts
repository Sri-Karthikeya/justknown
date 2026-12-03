import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// ---- TABLE 1: BRANCHES ----
export const branches = pgTable("branches", {
  id: varchar("id", { length: 10 }).primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
});

// ---- TABLE 2: SUBJECTS ----
export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  name: varchar("name", { length: 100 }).notNull(),
  isCommon: boolean("is_common").default(false),
});

// ---- TABLE 3: TESTS ----
export const tests = pgTable(
  "tests",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
    subjectId: integer("subject_id").references(() => subjects.id),
    chapterId: integer("chapter_id").references(() => syllabusChapters.id, { onDelete: "set null" }),
    testType: varchar("test_type", { length: 30 }).notNull(),
    difficulty: varchar("difficulty", { length: 10 }).default("mixed"),
    totalQuestions: integer("total_questions").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    year: integer("year"),
    tags: text("tags").array(),
    isActive: boolean("is_active").default(true),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => ({
    branchIdx: index("idx_tests_branch").on(t.branchId),
    typeIdx: index("idx_tests_type").on(t.testType),
    chapterIdx: index("idx_tests_chapter").on(t.chapterId),
  })
);

// ---- TABLE 4: TEST_PLAN_ACCESS ----
export const testPlanAccess = pgTable(
  "test_plan_access",
  {
    testId: integer("test_id")
      .references(() => tests.id, { onDelete: "cascade" })
      .notNull(),
    planType: varchar("plan_type", { length: 20 }).notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.testId, t.planType] }),
    planIdx: index("idx_tpa_plan").on(t.planType),
  })
);

// ---- TABLE 5: QUESTIONS ----
export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id")
      .references(() => tests.id, { onDelete: "cascade" })
      .notNull(),
    subjectId: integer("subject_id").references(() => subjects.id),
    questionNo: integer("question_no").notNull(),
    questionText: text("question_text").notNull(),
    optionA: text("option_a").notNull(),
    optionB: text("option_b").notNull(),
    optionC: text("option_c").notNull(),
    optionD: text("option_d").notNull(),
    correctOption: varchar("correct_option", { length: 1 }).notNull(),
    solution: text("solution"),
    topic: varchar("topic", { length: 100 }),
    difficulty: varchar("difficulty", { length: 10 }),
    imageUrl: text("image_url"),
  },
  (t) => ({
    testIdx: index("idx_questions_test").on(t.testId),
  })
);

// ---- TABLE 6: NOTES ----
export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  // When true, this row applies to every branch and branchId is left NULL —
  // mirrors the subjects.isCommon convention, so a "common subject" note
  // (Maths/Physics/Chemistry) is stored ONCE instead of once per branch.
  isCommon: boolean("is_common").default(false),
  subjectId: integer("subject_id").references(() => subjects.id),
  topic: varchar("topic", { length: 150 }).notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  content: text("content").notNull(),
  noteType: varchar("note_type", { length: 30 }).default("theory"),
  minPlan: varchar("min_plan", { length: 20 }).default("free"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

// ---- TABLE 7: FORMULAS ----
export const formulas = pgTable("formulas", {
  id: serial("id").primaryKey(),
  branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  isCommon: boolean("is_common").default(false),
  subjectId: integer("subject_id").references(() => subjects.id),
  topic: varchar("topic", { length: 150 }).notNull(),
  formulaName: varchar("formula_name", { length: 200 }).notNull(),
  formulaText: text("formula_text").notNull(),
  example: text("example"),
  minPlan: varchar("min_plan", { length: 20 }).default("plus"),
  isActive: boolean("is_active").default(true),
});

// ---- TABLE 8: CHEAT_SHEETS ----
export const cheatSheets = pgTable("cheat_sheets", {
  id: serial("id").primaryKey(),
  branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  isCommon: boolean("is_common").default(false),
  subjectId: integer("subject_id").references(() => subjects.id),
  topic: varchar("topic", { length: 150 }).notNull(),
  pointText: text("point_text").notNull(),
  importance: varchar("importance", { length: 10 }).default("medium"),
  minPlan: varchar("min_plan", { length: 20 }).default("plus"),
  isActive: boolean("is_active").default(true),
});

// ---- TABLES 9-11: DAILY_SCHEDULE (one table per plan tier) ----
// NOTE: previously a single `daily_schedule` table had `scheduledDate` as its
// ONLY unique column — meaning only ONE row could exist per date across the
// ENTIRE platform (not per branch). Scheduling CME then ECE for the same day
// would silently overwrite CME's row. Fixed here with a composite unique
// constraint on (scheduledDate, branchId) so every branch gets its own row.
export const dailyScheduleBasic = pgTable(
  "daily_schedule_basic",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id").references(() => tests.id),
    scheduledDate: date("scheduled_date").notNull(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  },
  (t) => ({
    dateBranchUq: uniqueIndex("daily_schedule_basic_date_branch_uidx").on(t.scheduledDate, t.branchId),
    dateIdx: index("idx_dsb_date").on(t.scheduledDate),
  })
);

export const dailySchedulePlus = pgTable(
  "daily_schedule_plus",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id").references(() => tests.id),
    scheduledDate: date("scheduled_date").notNull(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  },
  (t) => ({
    dateBranchUq: uniqueIndex("daily_schedule_plus_date_branch_uidx").on(t.scheduledDate, t.branchId),
    dateIdx: index("idx_dsp_date").on(t.scheduledDate),
  })
);

export const dailySchedulePro = pgTable(
  "daily_schedule_pro",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id").references(() => tests.id),
    scheduledDate: date("scheduled_date").notNull(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  },
  (t) => ({
    dateBranchUq: uniqueIndex("daily_schedule_pro_date_branch_uidx").on(t.scheduledDate, t.branchId),
    dateIdx: index("idx_dspro_date").on(t.scheduledDate),
  })
);

// ---- TABLES 12-13: WEEKLY_SCHEDULE (Plus and Pro only — no Basic weekly tier) ----
export const weeklySchedulePlus = pgTable(
  "weekly_schedule_plus",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id").references(() => tests.id),
    weekStart: date("week_start").notNull(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  },
  (t) => ({
    weekBranchUq: uniqueIndex("weekly_schedule_plus_week_branch_uidx").on(t.weekStart, t.branchId),
    weekIdx: index("idx_wsp_week").on(t.weekStart),
  })
);

export const weeklySchedulePro = pgTable(
  "weekly_schedule_pro",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id").references(() => tests.id),
    weekStart: date("week_start").notNull(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  },
  (t) => ({
    weekBranchUq: uniqueIndex("weekly_schedule_pro_week_branch_uidx").on(t.weekStart, t.branchId),
    weekIdx: index("idx_wspro_week").on(t.weekStart),
  })
);

// ---- TABLE 11: MATERIALS ----
export const materials = pgTable("materials", {
  id: serial("id").primaryKey(),
  branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
  isCommon: boolean("is_common").default(false),
  subjectId: integer("subject_id").references(() => subjects.id),
  title: varchar("title", { length: 200 }).notNull(),
  materialType: varchar("material_type", { length: 30 }).notNull(),
  fileUrl: text("file_url").notNull(),
  pages: integer("pages"),
  minPlan: varchar("min_plan", { length: 20 }).default("plus"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

// ---- TABLE: SYLLABUS_CHAPTERS ----
// A chapter always belongs to a subject (which already carries branchId /
// isCommon), so no separate branch column is needed here.
//
// IMPORTANT: `name` should match the `topic` string already used on that
// subject's questions (e.g. "Digital Electronics"). Proficiency tracking
// (see /api/tests/[id]/submit and /api/admin/syllabus/backfill) works by
// matching questions.topic → syllabus_chapters.name (case/whitespace
// insensitive) — there's no separate tagging step on individual questions.
export const syllabusChapters = pgTable(
  "syllabus_chapters",
  {
    id: serial("id").primaryKey(),
    subjectId: integer("subject_id")
      .references(() => subjects.id, { onDelete: "cascade" })
      .notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    chapterNo: integer("chapter_no").default(0),
    description: text("description"),
    isActive: boolean("is_active").default(true),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => ({
    subjectIdx: index("idx_syllabus_chapters_subject").on(t.subjectId),
  })
);

// ---- TABLE: SYLLABUS_TOPICS ----
// Purely content — a further breakdown shown under a chapter (e.g. chapter
// "Digital Electronics" → topics "Number Systems", "Logic Gates", ...).
// Deliberately has NO proficiency tracking: unlike syllabus_chapters.name
// (which matches questions.topic to compute real accuracy), there is no
// existing per-question field granular enough to link a question to one
// specific topic within a chapter, and no way to backfill that for tests
// already taken. So topics are informational only — just what's covered.
export const syllabusTopics = pgTable(
  "syllabus_topics",
  {
    id: serial("id").primaryKey(),
    chapterId: integer("chapter_id")
      .references(() => syllabusChapters.id, { onDelete: "cascade" })
      .notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    topicNo: integer("topic_no").default(0),
    description: text("description"),
    isActive: boolean("is_active").default(true),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => ({
    chapterIdx: index("idx_syllabus_topics_chapter").on(t.chapterId),
  })
);

// ---- TABLES: LEARNING PATHS ----
export const learningPaths = pgTable(
  "learning_paths",
  {
    id: serial("id").primaryKey(),
    chapterId: integer("chapter_id")
      .references(() => syllabusChapters.id, { onDelete: "restrict" })
      .notNull(),
    topicId: integer("topic_id").references(() => syllabusTopics.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(1),
    title: varchar("title", { length: 200 }).notNull(),
    summary: text("summary"),
    estMinutes: integer("est_minutes").notNull().default(0),
    bodyMd: text("body_md").notNull().default(""),
    keyPoints: jsonb("key_points").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    videoId: varchar("video_id", { length: 11 }),
    videoTitle: varchar("video_title", { length: 200 }),
    videoChannel: varchar("video_channel", { length: 120 }),
    videoMinutes: integer("video_minutes"),
    videoLanguage: varchar("video_language", { length: 20 }),
    videoStartSeconds: integer("video_start_seconds"),
    status: varchar("status", { length: 12 }).notNull().default("draft"),
    isFreePreview: boolean("is_free_preview").notNull().default(false),
    minQuizPercent: integer("min_quiz_percent").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (t) => ({
    chapterIdx: index("idx_lp_chapter").on(t.chapterId, t.position),
    singleChapterUq: uniqueIndex("lp_chapter_single_uidx").on(t.chapterId).where(sql`${t.topicId} IS NULL`),
    chapterTopicUq: uniqueIndex("lp_chapter_topic_uidx").on(t.chapterId, t.topicId).where(sql`${t.topicId} IS NOT NULL`),
  })
);

export const learningPathQuestions = pgTable(
  "learning_path_questions",
  {
    id: serial("id").primaryKey(),
    pathId: integer("path_id")
      .references(() => learningPaths.id, { onDelete: "cascade" })
      .notNull(),
    position: integer("position").notNull(),
    questionText: text("question_text").notNull(),
    optionA: text("option_a").notNull(),
    optionB: text("option_b").notNull(),
    optionC: text("option_c").notNull(),
    optionD: text("option_d").notNull(),
    correctOption: varchar("correct_option", { length: 1 }).notNull(),
    solution: text("solution"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => ({
    pathPositionUq: uniqueIndex("lpq_path_position_uidx").on(t.pathId, t.position),
  })
);

export const learningPathProgress = pgTable(
  "learning_path_progress",
  {
    uid: varchar("uid", { length: 100 }).notNull(),
    pathId: integer("path_id")
      .references(() => learningPaths.id, { onDelete: "cascade" })
      .notNull(),
    chapterId: integer("chapter_id").notNull(),
    quizAttempts: integer("quiz_attempts").notNull().default(0),
    bestScore: integer("best_score"),
    bestTotal: integer("best_total"),
    completedAt: timestamp("completed_at"),
    completedVersion: integer("completed_version"),
    startedAt: timestamp("started_at").defaultNow(),
    lastActivityAt: timestamp("last_activity_at").defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.uid, t.pathId] }),
    userChapterIdx: index("idx_lpp_uid_chapter").on(t.uid, t.chapterId),
  })
);

export const learningQuizAttempts = pgTable(
  "learning_quiz_attempts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    uid: varchar("uid", { length: 100 }).notNull(),
    pathId: integer("path_id")
      .references(() => learningPaths.id, { onDelete: "cascade" })
      .notNull(),
    pathVersion: integer("path_version").notNull(),
    questionIds: jsonb("question_ids").$type<number[]>().notNull(),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    submittedAt: timestamp("submitted_at"),
    score: integer("score"),
    total: integer("total"),
    answers: jsonb("answers").$type<Record<string, string>>(),
  },
  (t) => ({
    userPathIdx: index("idx_lqa_uid_path").on(t.uid, t.pathId),
  })
);

// ---- TABLES: PLUS TRIAL FOUNDATION ----
// Trial claims survive account deletion to prevent repeat trials by email.
export const trialClaims = pgTable(
  "trial_claims",
  {
    id: serial("id").primaryKey(),
    uid: varchar("uid", { length: 100 }).notNull(),
    emailHash: varchar("email_hash", { length: 64 }).notNull(),
    plan: varchar("plan", { length: 20 }).notNull().default("plus"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    ipHash: varchar("ip_hash", { length: 64 }),
    firebaseSyncedAt: timestamp("firebase_synced_at"),
  },
  (t) => ({
    uidUq: uniqueIndex("trial_claims_uid_uidx").on(t.uid),
    emailUq: uniqueIndex("trial_claims_email_uidx").on(t.emailHash),
  })
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: varchar("key", { length: 200 }).notNull(),
    windowStart: timestamp("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.key, t.windowStart] }),
  })
);

// ---- TABLE 12: INFO_PAGES ----
export const infoPages = pgTable(
  "info_pages",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    title: varchar("title", { length: 220 }).notNull(),
    subtitle: varchar("subtitle", { length: 280 }),
    category: varchar("category", { length: 80 }).default("general"),
    audience: varchar("audience", { length: 80 }).default("students"),
    summary: text("summary").notNull(),
    coverIcon: varchar("cover_icon", { length: 40 }).default("info"),
    accentColor: varchar("accent_color", { length: 30 }).default("blue"),
    content: text("content").notNull(),
    contentJson: jsonb("content_json"),
    links: jsonb("links"),
    tags: text("tags").array(),
    branchId: varchar("branch_id", { length: 10 }).references(() => branches.id),
    minPlan: varchar("min_plan", { length: 20 }).default("free"),
    priority: integer("priority").default(0),
    readMinutes: integer("read_minutes").default(3),
    isActive: boolean("is_active").default(true),
    publishedAt: timestamp("published_at").defaultNow(),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (t) => ({
    slugIdx: uniqueIndex("idx_info_pages_slug").on(t.slug),
    activeIdx: index("idx_info_pages_active").on(t.isActive),
    categoryIdx: index("idx_info_pages_category").on(t.category),
    branchIdx: index("idx_info_pages_branch").on(t.branchId),
  })
);

// ---- TABLE 13: PAYMENTS ----
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    uid: varchar("uid", { length: 100 }).notNull(),
    email: varchar("email", { length: 200 }).notNull(),
    planType: varchar("plan_type", { length: 20 }).notNull(),
    amount: integer("amount").notNull(),
    upiTxnId: varchar("upi_txn_id", { length: 100 }).unique(),
    screenshotUrl: text("screenshot_url"),
    status: varchar("status", { length: 20 }).default("pending"),
    submittedAt: timestamp("submitted_at").defaultNow(),
    verifiedAt: timestamp("verified_at"),
    verifiedBy: varchar("verified_by", { length: 100 }),
    reference: varchar("reference", { length: 24 }),
    sessionExpiresAt: timestamp("session_expires_at"),
    payeeUpiSnapshot: varchar("payee_upi_snapshot", { length: 100 }),
    screenshotPath: text("screenshot_path"),
    screenshotBytes: integer("screenshot_bytes"),
    ocrStatus: varchar("ocr_status", { length: 12 }),
    ocrAmountPaise: integer("ocr_amount_paise"),
    ocrCandidates: jsonb("ocr_candidates").$type<number[]>(),
    ocrConfidence: integer("ocr_confidence"),
    ocrMs: integer("ocr_ms"),
    ocrEngine: varchar("ocr_engine", { length: 20 }),
    flags: text("flags").array().notNull().default(sql`'{}'::text[]`),
    grantStartsAt: timestamp("grant_starts_at"),
    approvedAt: timestamp("approved_at"),
    approvedBy: varchar("approved_by", { length: 100 }),
    revokedAt: timestamp("revoked_at"),
    revokedBy: varchar("revoked_by", { length: 100 }),
    revokeReason: text("revoke_reason"),
    adminNote: text("admin_note"),
    ipHash: varchar("ip_hash", { length: 64 }),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => ({
    referenceUq: uniqueIndex("payments_reference_uidx").on(t.reference),
    openSessionUq: uniqueIndex("payments_one_open_session").on(t.uid).where(sql`${t.status} = 'awaiting_payment'`),
    statusSubmittedIdx: index("idx_payments_status_submitted").on(t.status, t.submittedAt.desc()),
    emailLowerIdx: index("idx_payments_email").on(sql`lower(${t.email})`),
  })
);

export const paymentSettings = pgTable("payment_settings", {
  id: integer("id").primaryKey().default(1),
  upiId: varchar("upi_id", { length: 100 }),
  payeeName: varchar("payee_name", { length: 50 }),
  isActive: boolean("is_active").notNull().default(false),
  updatedBy: varchar("updated_by", { length: 100 }),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => ({ oneRow: check("payment_settings_single_row", sql`${t.id} = 1`) }));

// ---- TABLE 14: PLATFORM_CONFIG ----
export const platformConfig = pgTable("platform_config", {
  id: serial("id").primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ---- TABLE 15: ADMIN_LOGS ----
export const adminLogs = pgTable("admin_logs", {
  id: serial("id").primaryKey(),
  adminUid: varchar("admin_uid", { length: 100 }).notNull(),
  action: varchar("action", { length: 200 }).notNull(),
  targetUid: varchar("target_uid", { length: 100 }),
  metadata: text("metadata"), // JSON string
  createdAt: timestamp("created_at").defaultNow(),
});

// ---- RELATIONS ----
export const testsRelations = relations(tests, ({ many, one }) => ({
  questions: many(questions),
  planAccess: many(testPlanAccess),
  branch: one(branches, { fields: [tests.branchId], references: [branches.id] }),
  subject: one(subjects, { fields: [tests.subjectId], references: [subjects.id] }),
  chapter: one(syllabusChapters, { fields: [tests.chapterId], references: [syllabusChapters.id] }),
}));

export const questionsRelations = relations(questions, ({ one }) => ({
  test: one(tests, { fields: [questions.testId], references: [tests.id] }),
  subject: one(subjects, { fields: [questions.subjectId], references: [subjects.id] }),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  branch: one(branches, { fields: [subjects.branchId], references: [branches.id] }),
  chapters: many(syllabusChapters),
}));

export const syllabusChaptersRelations = relations(syllabusChapters, ({ one, many }) => ({
  subject: one(subjects, { fields: [syllabusChapters.subjectId], references: [subjects.id] }),
  topics: many(syllabusTopics),
  learningPaths: many(learningPaths),
  tests: many(tests),
}));

export const syllabusTopicsRelations = relations(syllabusTopics, ({ one, many }) => ({
  chapter: one(syllabusChapters, { fields: [syllabusTopics.chapterId], references: [syllabusChapters.id] }),
  learningPaths: many(learningPaths),
}));

export const learningPathsRelations = relations(learningPaths, ({ one, many }) => ({
  chapter: one(syllabusChapters, { fields: [learningPaths.chapterId], references: [syllabusChapters.id] }),
  topic: one(syllabusTopics, { fields: [learningPaths.topicId], references: [syllabusTopics.id] }),
  questions: many(learningPathQuestions),
  progress: many(learningPathProgress),
  attempts: many(learningQuizAttempts),
}));

export const learningPathQuestionsRelations = relations(learningPathQuestions, ({ one }) => ({
  path: one(learningPaths, { fields: [learningPathQuestions.pathId], references: [learningPaths.id] }),
}));

export const learningPathProgressRelations = relations(learningPathProgress, ({ one }) => ({
  path: one(learningPaths, { fields: [learningPathProgress.pathId], references: [learningPaths.id] }),
}));

export const learningQuizAttemptsRelations = relations(learningQuizAttempts, ({ one }) => ({
  path: one(learningPaths, { fields: [learningQuizAttempts.pathId], references: [learningPaths.id] }),
}));
