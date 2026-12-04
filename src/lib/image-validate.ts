import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 1024 * 1024;

export async function normalizeProof(buffer: Buffer): Promise<Buffer> {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) throw new Error("size");
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (!isJpeg && !isPng && !isWebp) throw new Error("type");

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
