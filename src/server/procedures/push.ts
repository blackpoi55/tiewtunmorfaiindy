import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { AppError, proc, requireAccount } from "../core";
import { pushConfigured, sendTo } from "../push";

const endpoint = z.string().url().max(1000);

export const pushProcedures = {
  "push.status": proc("staff", z.object({ endpoint: endpoint.optional() }), async ({ endpoint: ep }, ctx) => {
    const acc = requireAccount(ctx);
    const [row] = ep
      ? await ctx.db
          .select({ notifyOrders: s.pushSubscriptions.notifyOrders, notifyAlerts: s.pushSubscriptions.notifyAlerts })
          .from(s.pushSubscriptions)
          .where(and(eq(s.pushSubscriptions.endpoint, ep), eq(s.pushSubscriptions.accountId, acc.id)))
      : [];
    return { configured: pushConfigured(), role: acc.role, subscribed: !!row, notifyOrders: row?.notifyOrders ?? true, notifyAlerts: row?.notifyAlerts ?? true };
  }),

  "push.subscribe": proc(
    "staff",
    z.object({
      endpoint,
      keys: z.object({ p256dh: z.string().min(10).max(400), auth: z.string().min(4).max(200) }),
      notifyOrders: z.boolean().default(true),
      notifyAlerts: z.boolean().default(true),
    }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      const values = {
        accountId: acc.id,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        notifyOrders: input.notifyOrders,
        notifyAlerts: input.notifyAlerts,
        userAgent: ctx.userAgent,
      };
      await ctx.db
        .insert(s.pushSubscriptions)
        .values(values)
        .onConflictDoUpdate({ target: s.pushSubscriptions.endpoint, set: values });
      return { ok: true };
    },
  ),

  "push.update": proc("staff", z.object({ endpoint, notifyOrders: z.boolean(), notifyAlerts: z.boolean() }), async (input, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db
      .update(s.pushSubscriptions)
      .set({ notifyOrders: input.notifyOrders, notifyAlerts: input.notifyAlerts })
      .where(and(eq(s.pushSubscriptions.endpoint, input.endpoint), eq(s.pushSubscriptions.accountId, acc.id)));
    return { ok: true };
  }),

  "push.unsubscribe": proc("staff", z.object({ endpoint }), async ({ endpoint: ep }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.delete(s.pushSubscriptions).where(and(eq(s.pushSubscriptions.endpoint, ep), eq(s.pushSubscriptions.accountId, acc.id)));
    return { ok: true };
  }),

  "push.test": proc("staff", z.object({ endpoint }), async ({ endpoint: ep }, ctx) => {
    const acc = requireAccount(ctx);
    if (!pushConfigured()) throw new AppError("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการแจ้งเตือน (VAPID)");
    const [sub] = await ctx.db
      .select()
      .from(s.pushSubscriptions)
      .where(and(eq(s.pushSubscriptions.endpoint, ep), eq(s.pushSubscriptions.accountId, acc.id)));
    if (!sub) throw new AppError("เครื่องนี้ยังไม่ได้เปิดการแจ้งเตือน");
    const r = await sendTo(ctx.db, sub, {
      title: "🔔 ทดสอบการแจ้งเตือน",
      body: `${acc.displayName} · เครื่องนี้จะได้รับแจ้งเตือนแบบนี้`,
      url: acc.role === "admin" ? "/admin" : "/kitchen",
      tag: "test",
    });
    if (!r.ok) throw new AppError("ส่งไม่สำเร็จ ลองปิดแล้วเปิดการแจ้งเตือนใหม่");
    return { ok: true };
  }),
};
