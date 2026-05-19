// Resize + compress an image in the browser before upload so we stay under MAX_IMAGE_BYTES.
// Always emits WebP when the browser supports it (Chrome/Firefox/Safari ≥14).

import { MAX_IMAGE_BYTES } from "./config";

export async function compressImage(
  file: File,
  opts: { maxEdge?: number; maxBytes?: number } = {},
): Promise<Blob> {
  const maxEdge = opts.maxEdge ?? 512;
  const maxBytes = opts.maxBytes ?? MAX_IMAGE_BYTES;
  if (file.size <= maxBytes && file.type === "image/webp") return file;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });

  // scale down to maxEdge (longest side)
  const ratio = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const w = Math.round(img.width * ratio);
  const h = Math.round(img.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unsupported");
  ctx.drawImage(img, 0, 0, w, h);

  // try a few quality levels until under budget
  for (const q of [0.86, 0.7, 0.55, 0.4, 0.28]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", q),
    );
    if (blob && blob.size <= maxBytes) return blob;
  }
  // last resort: smaller edge
  const small = document.createElement("canvas");
  small.width = Math.round(w * 0.6);
  small.height = Math.round(h * 0.6);
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    small.toBlob(resolve, "image/webp", 0.6),
  );
  if (!blob) throw new Error("compression failed");
  return blob;
}
