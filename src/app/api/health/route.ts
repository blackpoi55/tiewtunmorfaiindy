import { NextResponse } from "next/server";

/**
 * Setup check: which services are configured and whether the database answers.
 * Never returns secret values — only true/false and a scrubbed error message.
 */
function scrub(v: unknown): string {
  return String(v ?? "")
    .replace(/postgres(ql)?:\/\/\S+/gi, "[database-url]")
    .replace(/cloudinary:\/\/\S+/gi, "[cloudinary-url]")
    .replace(/(password|secret|token|key)=\S+/gi, "$1=[hidden]")
    .slice(0, 400);
}

export async function GET() {
  const env = {
    DATABASE_URL: !!process.env.DATABASE_URL,
    CLOUDINARY_URL: !!process.env.CLOUDINARY_URL,
    BLOB_READ_WRITE_TOKEN: !!process.env.BLOB_READ_WRITE_TOKEN,
    PUSHER: !!(process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET && process.env.PUSHER_CLUSTER),
    NEXT_PUBLIC_PUSHER_KEY: !!process.env.NEXT_PUBLIC_PUSHER_KEY,
    VAPID: !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
    CRON_SECRET: !!process.env.CRON_SECRET,
  };
  const out: Record<string, unknown> = { ok: false, env };

  try {
    await import("@/server/request");
    out.modules = "ok";
  } catch (e) {
    out.modules = scrub((e as Error).message);
  }

  try {
    const { getDb } = await import("@/db");
    const s = await import("@/db/schema");
    const { count } = await import("drizzle-orm");
    const db = await getDb();
    const [{ n }] = await db.select({ n: count() }).from(s.accounts);
    const [{ m }] = await db.select({ m: count() }).from(s.menuItems);
    out.database = { ok: true, accounts: n, menuItems: m };
    out.ok = out.modules === "ok";
  } catch (e) {
    const err = e as Error & { cause?: { message?: string; code?: string } };
    out.database = { ok: false, error: scrub(err.message), cause: scrub(err.cause?.message), code: err.cause?.code ?? null };
  }

  return NextResponse.json(out, { status: out.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
