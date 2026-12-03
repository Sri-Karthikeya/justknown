export function isChapterComplete(
  publishedPathIds: number[],
  completedPathIds: Set<number>,
): boolean {
  return publishedPathIds.length > 0 && publishedPathIds.every((id) => completedPathIds.has(id));
}
