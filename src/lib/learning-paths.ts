import { learningPathQuestions } from "@/db/schema";

// Explicitly select only fields safe to return before a quiz is submitted.
export const PUBLIC_QUESTION_COLUMNS = {
  id: learningPathQuestions.id,
  position: learningPathQuestions.position,
  questionText: learningPathQuestions.questionText,
  optionA: learningPathQuestions.optionA,
  optionB: learningPathQuestions.optionB,
  optionC: learningPathQuestions.optionC,
  optionD: learningPathQuestions.optionD,
} as const;
