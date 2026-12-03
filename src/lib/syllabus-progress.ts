import { adminDb } from "@/lib/firebase-admin";

export async function markChapterComplete(uid: string, chapterId: number): Promise<void> {
  await adminDb.ref(`2027users/${uid}/progress/syllabus/${chapterId}`).set(true);
}

export async function unmarkChapter(uid: string, chapterId: number): Promise<void> {
  await adminDb.ref(`2027users/${uid}/progress/syllabus/${chapterId}`).remove();
}
