export type OcrStatus = "matched" | "mismatch" | "uncertain" | "unreadable" | "error";
export type AmountWord = { text: string; confidence: number; bbox: { y0: number; y1: number } };
type Candidate = { rupees: number; confidence: number; height: number };

export function parseAmountWords(words: AmountWord[], expectedRupees: number) {
  const expectedPaise = expectedRupees * 100;
  const candidates: Candidate[] = [];
  for (const word of words) {
    if (!Number.isFinite(word.confidence) || word.confidence < 55) continue;
    let token = word.text.replace(/,/g, "").replace(/^\u20B9|^(?:Rs\.?|INR)/i, "").replace(/[.,;:]$/, "").trim();
    if (/^[27Zz%T](?=\d)/.test(token)) token = token.slice(1);
    if (!/^[0-9]{1,6}(?:\.[0-9]{1,2})?$/.test(token)) continue;
    const rupees = Number(token);
    if (!Number.isFinite(rupees) || rupees < 1 || rupees > 100000) continue;
    if (token.replace(/\D/g, "").length >= 8 && Math.round(rupees * 100) !== expectedPaise) continue;
    candidates.push({ rupees, confidence: word.confidence, height: Math.max(0, word.bbox.y1 - word.bbox.y0) });
  }
  const ordered = candidates.sort((a, b) => b.height - a.height || b.confidence - a.confidence);
  const primary = ordered[0];
  const candidatesRupees = [...new Set(ordered.map(({ rupees }) => rupees))].slice(0, 5);
  if (!primary) return { status: "unreadable" as const, amountPaise: null, candidatesRupees, confidence: null };
  const amountPaise = Math.round(primary.rupees * 100);
  return {
    status: amountPaise === expectedPaise ? "matched" as const : candidatesRupees.some((value) => Math.round(value * 100) === expectedPaise) ? "uncertain" as const : "mismatch" as const,
    amountPaise, candidatesRupees, confidence: primary.confidence,
  };
}
