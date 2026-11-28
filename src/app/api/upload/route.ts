import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { optimisedUrl, parseCloudinaryUrl, uploadToCloudinary } from "@/server/cloudinary";
import { currentAccount } from "@/server/request";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/**
 * Admin-only image upload (menu photos, payment slips).
 * Storage, first one configured wins: Cloudinary (CLOUDINARY_URL) → Vercel Blob (BLOB_READ_WRITE_TOKEN) → ./public/uploads (local dev).
 */
export async function POST(req: Request) {
  const acc = await currentAccount();
  if (!acc || acc.role !== "admin") return NextResponse.json({ ok: false, error: "ไม่มีสิทธิ์" }, { status: 403 });

  const form = await req.formData();
  const file = form.get("file");
  const kind = form.get("kind") === "slip" ? "slips" : "menu";
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "ไม่พบไฟล์" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ ok: false, error: "รองรับเฉพาะรูปภาพ" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: "ไฟล์ใหญ่เกินไป" }, { status: 400 });

  const id = `${new Date().toISOString().slice(0, 10)}-${randomBytes(12).toString("hex")}`;
  const name = `${kind}/${id}.${ext}`;

  const cloudinary = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
  if (cloudinary) {
    try {
      const url = await uploadToCloudinary(cloudinary, file, `indy/${kind}`, id);
      return NextResponse.json({ ok: true, url: kind === "menu" ? optimisedUrl(url) : url });
    } catch (err) {
      console.error("[upload] cloudinary", err);
      return NextResponse.json({ ok: false, error: "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
    }
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(name, file, { access: "public", contentType: file.type });
    return NextResponse.json({ ok: true, url: blob.url });
  }
  const dest = path.join(process.cwd(), "public", "uploads", name);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ ok: true, url: `/uploads/${name}` });
}
