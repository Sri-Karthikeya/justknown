import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("server-only", () => ({}));

import { MAX_UPLOAD_BYTES, normalizeProof } from "../../src/lib/image-validate";

async function createImage(format: "png" | "jpeg" | "webp"): Promise<Buffer> {
  return sharp({
    create: {
      width: 1601,
      height: 2,
      channels: 3,
      background: { r: 35, g: 80, b: 150 },
    },
  })[format]().toBuffer();
}

describe("normalizeProof image format validation", () => {
  it.each(["png", "jpeg", "webp"] as const)("normalizes a real %s image to WebP within limits", async (format) => {
    const normalized = await normalizeProof(await createImage(format));
    const metadata = await sharp(normalized).metadata();

    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBeLessThanOrEqual(1600);
    expect(metadata.height).toBeLessThanOrEqual(1600);
    expect(normalized.length).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
  });

  it.each([
    ["SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>')],
    ["text", Buffer.from("This is not an image")],
  ])("rejects %s data before image decoding", async (_label, input) => {
    await expect(normalizeProof(input)).rejects.toThrow("type");
  });

  it("rejects a 2 MB upload", async () => {
    const oversized = Buffer.alloc(2 * 1024 * 1024);
    oversized.set([0xff, 0xd8, 0xff]);
    await expect(normalizeProof(oversized)).rejects.toThrow("size");
  });
});
