import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import * as webpush from "web-push";
import type { DB } from "@/db";
import * as s from "@/db/schema";

export type PushPayload = { title: string; body: string; url: string; tag?: string; sticky?: boolean };
type Target = { kind: "orders" | "alerts"; admins?: boolean; kitchenIds?: number[] };

let configured = false;
export function pushConfigured(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  if (!configured) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://indy-qr-ordering.vercel.app", pub, priv);
    configured = true;
  }
  return true;
}

/** Run after the response is sent (falls back to fire-and-forget outside a request, e.g. tests). */
function defer(fn: () => Promise<void>) {
  try {
    after(fn);
  } catch {
    void fn().catch((e) => console.error("[push]", e));
  }
}

export async function sendTo(db: DB, sub: { id: number; endpoint: string; p256dh: string; auth: string }, payload: PushPayload) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: "high" });
    await db.update(s.pushSubscriptions).set({ lastSentAt: new Date() }).where(eq(s.pushSubscriptions.id, sub.id));
    return { ok: true as const };
  } catch (err) {
    const code = (err as { statusCode?: number }).statusCode;
    // the browser threw the subscription away (uninstalled, permission revoked…)
    if (code === 404 || code === 410) await db.delete(s.pushSubscriptions).where(eq(s.pushSubscriptions.id, sub.id));
    else console.error("[push] send failed", code, (err as Error).message);
    return { ok: false as const, code };
  }
}

async function deliver(db: DB, target: Target, payload: PushPayload) {
  const rows = await db
    .select({
      id: s.pushSubscriptions.id,
      endpoint: s.pushSubscriptions.endpoint,
      p256dh: s.pushSubscriptions.p256dh,
      auth: s.pushSubscriptions.auth,
      notifyOrders: s.pushSubscriptions.notifyOrders,
      notifyAlerts: s.pushSubscriptions.notifyAlerts,
      accountId: s.accounts.id,
      role: s.accounts.role,
    })
    .from(s.pushSubscriptions)
    .innerJoin(s.accounts, eq(s.accounts.id, s.pushSubscriptions.accountId))
    .where(eq(s.accounts.isActive, true));
  if (!rows.length) return;

  let kitchenOf = new Map<number, number[]>();
  if (target.kitchenIds?.length) {
    const links = await db
      .select()
      .from(s.accountKitchens)
      .where(
        and(
          inArray(
            s.accountKitchens.accountId,
            rows.map((r) => r.accountId),
          ),
          inArray(s.accountKitchens.kitchenId, target.kitchenIds),
        ),
      );
    kitchenOf = links.reduce((m, l) => m.set(l.accountId, [...(m.get(l.accountId) ?? []), l.kitchenId]), new Map<number, number[]>());
  }

  const chosen = rows.filter((r) => {
    if (target.kind === "orders" && !r.notifyOrders) return false;
    if (target.kind === "alerts" && !r.notifyAlerts) return false;
    if (r.role === "admin") return !!target.admins;
    return (kitchenOf.get(r.accountId)?.length ?? 0) > 0;
  });
  await Promise.all(chosen.map((r) => sendTo(db, r, payload)));
}

/** Queue a notification; a no-op when VAPID keys aren't configured. */
export function notify(db: DB, target: Target, payload: PushPayload) {
  if (!pushConfigured()) return;
  defer(() => deliver(db, target, payload));
}
