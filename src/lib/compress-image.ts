"use client";

const INPUT_LIMIT = 12 * 1024 * 1024;
const OUTPUT_LIMIT = 1024 * 1024;

function loadImage(file: File): Promise<{ image: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file).then((bitmap) => ({
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, width: image.naturalWidth, height: image.naturalHeight, cleanup: () => URL.revokeObjectURL(url) });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Please choose a PNG or JPEG screenshot.")); };
    image.src = url;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not compress screenshot.")), type, quality));
}

export async function compressScreenshot(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size > INPUT_LIMIT) throw new Error("Choose an image smaller than 12 MB.");
  let decoded: Awaited<ReturnType<typeof loadImage>>;
  try { decoded = await loadImage(file); } catch { throw new Error("Please choose a normal PNG or JPEG screenshot."); }
  try {
    let scale = Math.min(1, 1600 / Math.max(decoded.width, decoded.height));
    for (let pass = 0; pass < 3; pass += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(decoded.width * scale));
      canvas.height = Math.max(1, Math.round(decoded.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare screenshot.");
      context.drawImage(decoded.image, 0, 0, canvas.width, canvas.height);
      let quality = 0.7;
      let blob = await canvasBlob(canvas, "image/webp", quality);
      if (blob.type !== "image/webp") blob = await canvasBlob(canvas, "image/jpeg", quality);
      while (blob.size > 400 * 1024 && quality > 0.45) {
        quality = Math.max(0.45, quality - 0.1);
        blob = await canvasBlob(canvas, blob.type, quality);
      }
      if (blob.size <= 800 * 1024) return blob;
      if (pass < 2) scale *= 0.8;
      else if (blob.size <= OUTPUT_LIMIT) return blob;
    }
  } finally { decoded.cleanup(); }
  throw new Error("Image too large, please crop the screenshot.");
}
