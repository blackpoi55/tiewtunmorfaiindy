import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { eq } from "drizzle-orm";
import { DatabaseNotConfiguredError } from "@/db";
import * as s from "@/db/schema";
import { AppError } from "@/server/core";
import { announce, trackChanges } from "@/server/realtime";
import { registry } from "@/server/registry";
import { buildCtx } from "@/server/request";

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function POST(req: Request, ctx: RouteContext<"/api/rpc/[name]">) {
  const { name } = await ctx.params;
  const p = (registry as Record<string, (typeof registry)[keyof typeof registry]>)[name];
  if (!p) return NextResponse.json({ ok: false, error: "ไม่พบคำสั่ง" }, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });

  try {
    const c = await buildCtx();
    if (p.access !== "public") {
      if (!c.account) throw new AppError("กรุณาเข้าสู่ระบบ", 401);
      if (p.access === "admin" && c.account.role !== "admin") throw new AppError("ไม่มีสิทธิ์", 403);
      if (p.access === "kitchen" && c.account.role !== "admin" && c.account.role !== "kitchen") throw new AppError("ไม่มีสิทธิ์", 403);
    }
    let body: unknown = undefined;
    const text = await req.text();
    if (text) body = JSON.parse(text);
    const input = p.input.parse(body);
    const { result: data, changed } = await trackChanges(() =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (p.handler as any)(input, c),
    );
    if (changed) {
      // the write has committed by now, so screens that react will read the new state
      const [row] = await c.db.select({ v: s.settings.liveVersion }).from(s.settings).where(eq(s.settings.id, 1));
      await announce(row?.v ?? 0);
    }
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    if (err instanceof AppError) return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    if (err instanceof ZodError) {
      return NextResponse.json({ ok: false, error: err.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
    }
    if (err instanceof SyntaxError) return NextResponse.json({ ok: false, error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ ok: false, error: "ระบบยังไม่ได้เชื่อมฐานข้อมูล (ตั้งค่า DATABASE_URL ใน Vercel)" }, { status: 503 });
    }
    console.error(`[rpc ${name}]`, err);
    return NextResponse.json({ ok: false, error: "ระบบขัดข้อง ลองใหม่อีกครั้ง" }, { status: 500 });
  }
}
