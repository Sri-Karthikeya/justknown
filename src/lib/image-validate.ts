import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 1024 * 1024;

export async function normalizeProof(buffer: Buffer): Promise<Buffer> {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) throw new Error("size");
  const image = sharp(buffer, { limitInputPixels: 25_000_000, failOn: "error" });
  const metadata = await image.metadata();
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) throw new Error("type");
  const normalized = await image.rotate().resize({
    width: 1600,
    height: 1600,
    fit: "inside",
    withoutEnlargement: true,
  }).webp({ quality: 70 }).toBuffer();
  if (normalized.length > MAX_UPLOAD_BYTES) throw new Error("size");
  return normalized;
}
