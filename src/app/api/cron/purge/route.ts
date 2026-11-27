import { NextResponse } from "next/server";
import { lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";

/** Daily (Vercel Cron): drop IP / user-agent data older than 90 days (PDPA) and stale auth rows. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const db = await getDb();
  const cutoff = new Date(Date.now() - 90 * 86400_000);
  await db.update(s.orders).set({ ip: null, userAgent: null }).where(lt(s.orders.createdAt, cutoff));
  await db.update(s.devices).set({ lastIp: null, userAgent: null }).where(lt(s.devices.lastSeenAt, cutoff));
  await db.update(s.deviceBlocks).set({ ipAtBlock: null }).where(lt(s.deviceBlocks.blockedAt, cutoff));
  await db.update(s.blockAlerts).set({ ip: null }).where(lt(s.blockAlerts.createdAt, cutoff));
  await db.delete(s.loginFailures).where(lt(s.loginFailures.at, new Date(Date.now() - 86400_000)));
  await db.delete(s.authSessions).where(lt(s.authSessions.expiresAt, new Date()));
  await db.delete(s.ipBlocks).where(lt(s.ipBlocks.expiresAt, sql`now() - interval '30 days'`));
  return NextResponse.json({ ok: true });
}
