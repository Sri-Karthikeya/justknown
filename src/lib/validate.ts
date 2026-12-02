import { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { apiError } from "@/lib/api-errors";

const MAX_JSON_BYTES = 32 * 1024;

export type ParsedJson<T> =
  | { ok: true; data: T }
  | { ok: false; response: Response };

export async function parseJson<T>(
  req: NextRequest,
  schema: ZodType<T>
): Promise<ParsedJson<T>> {
  const reader = req.body?.getReader();
  if (!reader) {
    return { ok: false, response: apiError(400, "invalid_input", "Invalid request") };
  }

  const decoder = new TextDecoder();
  let body = "";
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > MAX_JSON_BYTES) {
        await reader.cancel();
        return { ok: false, response: apiError(400, "invalid_input", "Invalid request") };
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const parsed = schema.safeParse(JSON.parse(body));
    if (!parsed.success) {
      return { ok: false, response: apiError(400, "invalid_input", "Invalid request") };
    }
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, response: apiError(400, "invalid_input", "Invalid request") };
  } finally {
    reader.releaseLock();
  }
}
