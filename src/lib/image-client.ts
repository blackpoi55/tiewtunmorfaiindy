"use client";

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function drawScaled(img: HTMLImageElement, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, w, h };
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));

/** Shrinks a photo in the browser (long side ≤ maxSide) and re-encodes as WebP (JPEG fallback). */
export async function compressImage(file: File, maxSide = 1200, quality = 0.82): Promise<File> {
  const img = await loadImage(file);
  const { canvas } = drawScaled(img, maxSide);
  let blob = await toBlob(canvas, "image/webp", quality);
  let type = "image/webp";
  if (!blob || blob.type !== "image/webp") {
    blob = await toBlob(canvas, "image/jpeg", quality);
    type = "image/jpeg";
  }
  if (!blob) return file;
  return new File([blob], `photo.${type === "image/webp" ? "webp" : "jpg"}`, { type });
}

/** Reads the QR code printed on a bank slip photo. Returns null when none is found. */
export async function readSlipQr(file: File): Promise<string | null> {
  const { default: jsQR } = await import("jsqr");
  const img = await loadImage(file);
  for (const side of [1600, 1000, 700, 2200]) {
    const { ctx, w, h } = drawScaled(img, side);
    const data = ctx.getImageData(0, 0, w, h);
    const code = jsQR(data.data, w, h, { inversionAttempts: "attemptBoth" });
    if (code?.data) return code.data;
  }
  return null;
}

export async function uploadImage(file: File, kind: "menu" | "slip"): Promise<string> {
  const small = await compressImage(file, kind === "slip" ? 1600 : 1200);
  const fd = new FormData();
  fd.append("file", small);
  fd.append("kind", kind);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const json = (await res.json().catch(() => null)) as { ok: boolean; url?: string; error?: string } | null;
  if (!json?.ok || !json.url) throw new Error(json?.error ?? "อัปโหลดไม่สำเร็จ");
  return json.url;
}
