import "server-only";
import path from "node:path";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import { parseAmountWords, type OcrStatus } from "@/lib/ocr/parse-amount";

export type { OcrStatus };
export interface OcrResult {
  status: OcrStatus;
  amountPaise: number | null;
  candidatesRupees: number[];
  confidence: number | null;
  ms: number;
  engine: "tesseract";
}

let workerPromise: ReturnType<typeof createWorker> | null = null;
let queue: Promise<unknown> = Promise.resolve();
function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker("eng", 1, { langPath: path.join(process.cwd(), "ocr-data"), gzip: false, cachePath: "/tmp" })
      .then(async (worker) => { await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT }); return worker; });
  }
  return workerPromise;
}

async function recognize(webp: Buffer, expectedRupees: number): Promise<OcrResult> {
  const start = Date.now();
  const image = await sharp(webp).resize({ width: 1200, withoutEnlargement: true }).grayscale().normalize().sharpen({ sigma: 0.8 }).png().toBuffer();
  const worker = await getWorker();
  const recognized = await worker.recognize(image);
  return { ...parseAmountWords(recognized.data.words, expectedRupees), ms: Date.now() - start, engine: "tesseract" };
}

const errorResult = (ms: number): OcrResult => ({ status: "error", amountPaise: null, candidatesRupees: [], confidence: null, ms, engine: "tesseract" });
export async function extractAmount(webp: Buffer, expectedRupees: number): Promise<OcrResult> {
  const start = Date.now();
  const timeoutMs = Math.max(1, Math.min(7000, Number(process.env.OCR_TIMEOUT_MS) || 7000));
  let timedOut = false;
  const work = queue.then(() => recognize(webp, expectedRupees));
  queue = work.catch(() => undefined);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<OcrResult>((resolve) => { timeout = setTimeout(() => { timedOut = true; resolve(errorResult(Date.now() - start)); }, timeoutMs); })]);
  } catch {
    return errorResult(Date.now() - start);
  } finally {
    if (timeout && !timedOut) clearTimeout(timeout);
    if (timedOut) void work.catch(() => undefined);
  }
}
