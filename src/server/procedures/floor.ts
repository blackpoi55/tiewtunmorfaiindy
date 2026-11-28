import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { DBorTx } from "@/db";
import * as s from "@/db/schema";
import { buildPaymentLines, cashChange, outstanding, type BillItem } from "@/lib/billing";
import { promptPayPayload } from "@/lib/promptpay";
import { slipRefFromPayload } from "@/lib/slip";
import { bangkokDayRange, bangkokToday, isIdle } from "@/lib/time";
import { AppError, audit, bumpLive, getSettings, id, isUniqueViolation, proc, requireAccount, requiredText, shortText, token } from "../core";
import { menuImages } from "../menu-data";

/** Order items of a session with how many units are already paid (non-voided payments). */
async function billItems(db: DBorTx, sessionIds: number[], lock = false) {
  if (!sessionIds.length) return [];
  const q = db
    .select({
      id: s.orderItems.id,
      menuItemId: s.orderItems.menuItemId,
      sessionId: s.orders.tableSessionId,
      orderId: s.orderItems.orderId,
      kitchenId: s.orderItems.kitchenId,
      name: s.orderItems.nameSnapshot,
      options: s.orderItems.optionsSnapshot,
      unitPrice: s.orderItems.unitPrice,
      qty: s.orderItems.qty,
      note: s.orderItems.note,
      status: s.orderItems.status,
      cancelReason: s.orderItems.cancelReason,
      createdAt: s.orderItems.createdAt,
      deviceId: s.orders.deviceId,
      ip: s.orders.ip,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(inArray(s.orders.tableSessionId, sessionIds))
    .orderBy(asc(s.orderItems.createdAt), asc(s.orderItems.id));
  const rows = lock ? await q.for("update", { of: s.orderItems }) : await q;
  const ids = rows.map((r) => r.id);
  const paid = ids.length
    ? await db
        .select({ orderItemId: s.paymentItems.orderItemId, qty: sql<number>`sum(${s.paymentItems.qty})::int` })
        .from(s.paymentItems)
        .innerJoin(s.payments, eq(s.payments.id, s.paymentItems.paymentId))
        .where(and(inArray(s.paymentItems.orderItemId, ids), isNull(s.payments.voidedAt)))
        .groupBy(s.paymentItems.orderItemId)
    : [];
  const paidMap = new Map(paid.map((p) => [p.orderItemId, p.qty]));
  return rows.map((r) => ({ ...r, paidQty: paidMap.get(r.id) ?? 0 }));
}

async function openSessionOrThrow(db: DBorTx, sessionId: number) {
  const [sess] = await db.select().from(s.tableSessions).where(eq(s.tableSessions.id, sessionId));
  if (!sess) throw new AppError("ไม่พบรอบโต๊ะ", 404);
  if (sess.status !== "open") throw new AppError("โต๊ะนี้ปิดบิลแล้ว");
  return sess;
}

export const floorProcedures = {
  "admin.overview": proc("admin", z.object({}).optional(), async (_i, ctx) => {
    const { db } = ctx;
    const settings = await getSettings(db);
    const tables = await db.select().from(s.diningTables).where(eq(s.diningTables.isActive, true)).orderBy(asc(s.diningTables.sort), asc(s.diningTables.id));
    const sessions = await db.select().from(s.tableSessions).where(eq(s.tableSessions.status, "open"));
    const items = await billItems(
      db,
      sessions.map((x) => x.id),
    );
    const alerts = await db
      .select({
        id: s.blockAlerts.id,
        kind: s.blockAlerts.kind,
        createdAt: s.blockAlerts.createdAt,
        tableName: s.diningTables.name,
        reason: s.deviceBlocks.reason,
        note: s.deviceBlocks.note,
        blockedAt: s.deviceBlocks.blockedAt,
      })
      .from(s.blockAlerts)
      .innerJoin(s.deviceBlocks, eq(s.deviceBlocks.id, s.blockAlerts.blockId))
      .leftJoin(s.diningTables, eq(s.diningTables.id, s.blockAlerts.tableId))
      .where(isNull(s.blockAlerts.acknowledgedAt))
      .orderBy(desc(s.blockAlerts.createdAt))
      .limit(20);

    // pictures of what each table ordered (latest first)
    const menuIds = [...new Set(items.map((i) => i.menuItemId).filter((x): x is number => !!x))];
    const pics = menuIds.length
      ? new Map((await db.select({ id: s.menuItems.id, url: s.menuItems.imageUrl }).from(s.menuItems).where(inArray(s.menuItems.id, menuIds))).map((m) => [m.id, m.url]))
      : new Map<number, string | null>();

    const { start, end } = bangkokDayRange(bangkokToday());
    const [today] = await db
      .select({
        sales: sql<number>`coalesce(sum(${s.payments.amount}),0)::int`,
        bills: sql<number>`count(distinct ${s.payments.tableSessionId})::int`,
      })
      .from(s.payments)
      .where(and(gte(s.payments.createdAt, start), lt(s.payments.createdAt, end), isNull(s.payments.voidedAt)));

    return {
      version: settings.liveVersion,
      today,
      pollSec: settings.pollStaffSec,
      qrMode: settings.qrMode,
      promptpayReady: !!settings.promptpayId,
      alerts,
      tables: tables.map((t) => {
        const sess = sessions.find((x) => x.tableId === t.id) ?? null;
        const its = sess ? items.filter((i) => i.sessionId === sess.id) : [];
        const live = its.filter((i) => i.status !== "cancelled");
        const out = outstanding(its as BillItem[]);
        const thumbs: { url: string | null; name: string }[] = [];
        for (const i of [...live].reverse()) {
          if (thumbs.some((t) => t.name === i.name)) continue;
          thumbs.push({ url: (i.menuItemId && pics.get(i.menuItemId)) || null, name: i.name });
        }
        return {
          id: t.id,
          name: t.name,
          session: sess
            ? {
                id: sess.id,
                openedAt: sess.openedAt,
                lastActivityAt: sess.lastActivityAt,
                idle: isIdle(sess.lastActivityAt, settings.idleHours),
                newCount: live.filter((i) => i.status === "new").reduce((a, i) => a + i.qty, 0),
                cookingCount: live.filter((i) => i.status === "cooking").reduce((a, i) => a + i.qty, 0),
                doneCount: live.filter((i) => i.status === "done").reduce((a, i) => a + i.qty, 0),
                total: live.reduce((a, i) => a + i.qty * i.unitPrice, 0),
                outstanding: out.total,
                dishes: thumbs.length,
                thumbs: thumbs.slice(0, 4),
              }
            : null,
        };
      }),
    };
  }),

  "admin.openTable": proc("admin", z.object({ tableId: id }), async ({ tableId }, ctx) => {
    const acc = requireAccount(ctx);
    try {
      return await ctx.db.transaction(async (tx) => {
        const settings = await getSettings(tx);
        const [t] = await tx.select().from(s.diningTables).where(eq(s.diningTables.id, tableId));
        if (!t || !t.isActive) throw new AppError("ไม่พบโต๊ะ", 404);
        const [sess] = await tx
          .insert(s.tableSessions)
          .values({ tableId, openedBy: acc.id, qrToken: settings.qrMode === "per_session" ? token(16) : null })
          .returning();
        await audit(tx, acc, "table.open", { type: "table_session", id: sess.id }, { table: t.name });
        await bumpLive(tx);
        return { sessionId: sess.id };
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("โต๊ะนี้เปิดอยู่แล้ว");
      throw e;
    }
  }),

  "admin.session": proc("admin", z.object({ sessionId: id }), async ({ sessionId }, ctx) => {
    const { db } = ctx;
    const settings = await getSettings(db);
    const [row] = await db
      .select({ session: s.tableSessions, table: s.diningTables })
      .from(s.tableSessions)
      .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
      .where(eq(s.tableSessions.id, sessionId));
    if (!row) throw new AppError("ไม่พบรอบโต๊ะ", 404);
    const items = await billItems(db, [sessionId]);
    const images = await menuImages(db, items.map((i) => i.menuItemId));
    const kitchens = await db.select({ id: s.kitchens.id, name: s.kitchens.name }).from(s.kitchens);
    const pays = await db
      .select({
        id: s.payments.id,
        method: s.payments.method,
        amount: s.payments.amount,
        cashReceived: s.payments.cashReceived,
        changeGiven: s.payments.changeGiven,
        slipUrl: s.payments.slipUrl,
        slipVerified: s.payments.slipVerified,
        createdAt: s.payments.createdAt,
        voidedAt: s.payments.voidedAt,
        voidReason: s.payments.voidReason,
        receivedBy: s.accounts.displayName,
      })
      .from(s.payments)
      .leftJoin(s.accounts, eq(s.accounts.id, s.payments.receivedBy))
      .where(eq(s.payments.tableSessionId, sessionId))
      .orderBy(asc(s.payments.createdAt));
    const deviceIds = [...new Set(items.map((i) => i.deviceId).filter((d): d is string => !!d))];
    const blocks = deviceIds.length
      ? await db
          .select({ deviceId: s.deviceBlocks.deviceId, id: s.deviceBlocks.id })
          .from(s.deviceBlocks)
          .where(and(inArray(s.deviceBlocks.deviceId, deviceIds), isNull(s.deviceBlocks.unblockedAt)))
      : [];
    const otherTables = await db
      .select({ id: s.diningTables.id, name: s.diningTables.name })
      .from(s.diningTables)
      .where(and(eq(s.diningTables.isActive, true), sql`not exists (select 1 from table_sessions ts where ts.table_id = ${s.diningTables.id} and ts.status = 'open')`))
      .orderBy(asc(s.diningTables.sort));

    return {
      version: settings.liveVersion,
      pollSec: settings.pollStaffSec,
      promptpayId: settings.promptpayId,
      promptpayName: settings.promptpayName,
      qrMode: settings.qrMode,
      session: { ...row.session, idle: isIdle(row.session.lastActivityAt, settings.idleHours) },
      table: { id: row.table.id, name: row.table.name, qrToken: row.table.qrToken },
      kitchens,
      items: items.map((i) => ({ ...i, imageUrl: (i.menuItemId && images.get(i.menuItemId)) || null, blocked: blocks.some((b) => b.deviceId === i.deviceId) })),
      payments: pays,
      outstanding: outstanding(items as BillItem[]).total,
      freeTables: otherTables,
    };
  }),

  "admin.promptpay": proc("admin", z.object({ amount: z.number().int().positive() }), async ({ amount }, ctx) => {
    const settings = await getSettings(ctx.db);
    if (!settings.promptpayId) throw new AppError("ยังไม่ได้ตั้งค่าพร้อมเพย์ (ตั้งค่าร้าน)");
    return { payload: promptPayPayload(settings.promptpayId, amount), name: settings.promptpayName };
  }),

  "admin.payment": proc("admin", z.object({ paymentId: id }), async ({ paymentId }, ctx) => {
    const { db } = ctx;
    const voider = sql<string | null>`(select display_name from accounts a where a.id = ${s.payments.voidedBy})`;
    const [p] = await db
      .select({
        id: s.payments.id,
        method: s.payments.method,
        amount: s.payments.amount,
        cashReceived: s.payments.cashReceived,
        changeGiven: s.payments.changeGiven,
        slipUrl: s.payments.slipUrl,
        slipVerified: s.payments.slipVerified,
        createdAt: s.payments.createdAt,
        voidedAt: s.payments.voidedAt,
        voidReason: s.payments.voidReason,
        voidedBy: voider,
        receivedBy: s.accounts.displayName,
        sessionId: s.tableSessions.id,
        sessionStatus: s.tableSessions.status,
        openedAt: s.tableSessions.openedAt,
        closedAt: s.tableSessions.closedAt,
        tableName: s.diningTables.name,
      })
      .from(s.payments)
      .innerJoin(s.tableSessions, eq(s.tableSessions.id, s.payments.tableSessionId))
      .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
      .leftJoin(s.accounts, eq(s.accounts.id, s.payments.receivedBy))
      .where(eq(s.payments.id, paymentId));
    if (!p) throw new AppError("ไม่พบรายการชำระ", 404);

    const lines = await db
      .select({
        orderItemId: s.paymentItems.orderItemId,
        qty: s.paymentItems.qty,
        amount: s.paymentItems.amount,
        name: s.orderItems.nameSnapshot,
        options: s.orderItems.optionsSnapshot,
        note: s.orderItems.note,
        unitPrice: s.orderItems.unitPrice,
        menuItemId: s.orderItems.menuItemId,
        orderedAt: s.orderItems.createdAt,
      })
      .from(s.paymentItems)
      .innerJoin(s.orderItems, eq(s.orderItems.id, s.paymentItems.orderItemId))
      .where(eq(s.paymentItems.paymentId, paymentId))
      .orderBy(asc(s.orderItems.createdAt), asc(s.orderItems.id));
    const images = await menuImages(db, lines.map((l) => l.menuItemId));

    // the other payments of the same bill (split bills)
    const siblings = await db
      .select({ id: s.payments.id, method: s.payments.method, amount: s.payments.amount, createdAt: s.payments.createdAt, voidedAt: s.payments.voidedAt })
      .from(s.payments)
      .where(eq(s.payments.tableSessionId, p.sessionId))
      .orderBy(asc(s.payments.createdAt));

    return { ...p, lines: lines.map((l) => ({ ...l, imageUrl: (l.menuItemId && images.get(l.menuItemId)) || null })), siblings };
  }),

  "admin.promptpayPreview": proc("admin", z.object({ id: z.string().regex(/^\d{10}$|^\d{13}$|^\d{15}$/) }), async ({ id: ppId }) => {
    return { payload: promptPayPayload(ppId, 0) };
  }),

  "admin.cancelItem": proc("admin", z.object({ orderItemId: id, reason: requiredText(200, "กรุณาใส่เหตุผล") }), async ({ orderItemId, reason }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      const [it] = await tx.select().from(s.orderItems).where(eq(s.orderItems.id, orderItemId)).for("update");
      if (!it) throw new AppError("ไม่พบรายการ", 404);
      if (it.status === "cancelled") return;
      const [paid] = await tx
        .select({ n: sql<number>`coalesce(sum(${s.paymentItems.qty}),0)::int` })
        .from(s.paymentItems)
        .innerJoin(s.payments, eq(s.payments.id, s.paymentItems.paymentId))
        .where(and(eq(s.paymentItems.orderItemId, orderItemId), isNull(s.payments.voidedAt)));
      if (paid.n > 0) throw new AppError("รายการนี้ชำระแล้ว ต้องยกเลิกการชำระก่อน");
      await tx
        .update(s.orderItems)
        .set({ status: "cancelled", cancelReason: reason, cancelledBy: acc.id, cancelledAt: new Date(), updatedAt: new Date() })
        .where(eq(s.orderItems.id, orderItemId));
      await audit(tx, acc, "order_item.cancel", { type: "order_item", id: orderItemId }, { name: it.nameSnapshot, qty: it.qty, reason });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.pay": proc(
    "admin",
    z.object({
      sessionId: id,
      method: z.enum(["cash", "transfer"]),
      lines: z.array(z.object({ orderItemId: id, qty: z.number().int().positive() })).min(1, "ยังไม่ได้เลือกรายการ"),
      cashReceived: z.number().int().nonnegative().optional(),
      slipUrl: z.string().max(500).optional(),
      slipPayload: z.string().max(1000).optional(),
      confirmUnverified: z.boolean().optional(),
    }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      try {
        return await ctx.db.transaction(async (tx) => {
          await openSessionOrThrow(tx, input.sessionId);
          const items = await billItems(tx, [input.sessionId], true);
          const built = buildPaymentLines(items as BillItem[], input.lines);
          if (!built.ok) throw new AppError(built.error);

          let cashReceived: number | null = null;
          let changeGiven: number | null = null;
          let slipRef: string | null = null;
          let slipVerified = false;
          if (input.method === "cash") {
            const c = cashChange(built.total, input.cashReceived ?? -1);
            if (!c.ok) throw new AppError(c.error);
            cashReceived = input.cashReceived!;
            changeGiven = c.change;
          } else {
            if (!input.slipUrl) throw new AppError("กรุณาถ่ายรูปสลิป");
            if (input.slipPayload) {
              slipRef = slipRefFromPayload(input.slipPayload);
              const [dupe] = await tx
                .select({ id: s.payments.id, createdAt: s.payments.createdAt, table: s.diningTables.name })
                .from(s.payments)
                .innerJoin(s.tableSessions, eq(s.tableSessions.id, s.payments.tableSessionId))
                .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
                .where(and(eq(s.payments.slipRef, slipRef), isNull(s.payments.voidedAt)));
              if (dupe) {
                const when = dupe.createdAt.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
                throw new AppError(`สลิปนี้เคยใช้แล้ว · ${dupe.table} · ${when}`, 409);
              }
              slipVerified = true;
            } else if (!input.confirmUnverified) {
              throw new AppError("อ่าน QR บนสลิปไม่ได้ ต้องยืนยันเอง");
            }
          }

          const [pay] = await tx
            .insert(s.payments)
            .values({
              tableSessionId: input.sessionId,
              method: input.method,
              amount: built.total,
              cashReceived,
              changeGiven,
              slipUrl: input.slipUrl ?? null,
              slipRef,
              slipVerified,
              receivedBy: acc.id,
            })
            .returning();
          await tx.insert(s.paymentItems).values(built.lines.map((l) => ({ ...l, paymentId: pay.id })));

          const after = items.map((i) => {
            const l = built.lines.find((x) => x.orderItemId === i.id);
            return { ...i, paidQty: i.paidQty + (l?.qty ?? 0) };
          });
          const remaining = outstanding(after as BillItem[]).total;
          if (remaining === 0) {
            await tx.update(s.tableSessions).set({ status: "closed", closedAt: new Date(), closedBy: acc.id }).where(eq(s.tableSessions.id, input.sessionId));
          }
          await audit(tx, acc, "payment.create", { type: "payment", id: pay.id }, { method: input.method, amount: built.total, slipVerified, closed: remaining === 0 });
          await bumpLive(tx);
          return { paymentId: pay.id, amount: built.total, change: changeGiven, remaining, closed: remaining === 0 };
        });
      } catch (e) {
        if (isUniqueViolation(e)) throw new AppError("สลิปนี้เคยใช้แล้ว", 409);
        throw e;
      }
    },
  ),

  "admin.voidPayment": proc("admin", z.object({ paymentId: id, reason: requiredText(200, "กรุณาใส่เหตุผล") }), async ({ paymentId, reason }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      const [p] = await tx.select().from(s.payments).where(eq(s.payments.id, paymentId)).for("update");
      if (!p) throw new AppError("ไม่พบรายการชำระ", 404);
      if (p.voidedAt) return;
      const [sess] = await tx.select().from(s.tableSessions).where(eq(s.tableSessions.id, p.tableSessionId));
      if (sess.status === "closed") {
        const [other] = await tx
          .select({ id: s.tableSessions.id })
          .from(s.tableSessions)
          .where(and(eq(s.tableSessions.tableId, sess.tableId), eq(s.tableSessions.status, "open")));
        if (other) throw new AppError("โต๊ะนี้เปิดรอบใหม่แล้ว ยกเลิกการชำระไม่ได้");
        await tx.update(s.tableSessions).set({ status: "open", closedAt: null, closedBy: null, lastActivityAt: new Date() }).where(eq(s.tableSessions.id, sess.id));
      }
      await tx.update(s.payments).set({ voidedAt: new Date(), voidedBy: acc.id, voidReason: reason }).where(eq(s.payments.id, paymentId));
      await audit(tx, acc, "payment.void", { type: "payment", id: paymentId }, { amount: p.amount, method: p.method, reason });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.closeSession": proc("admin", z.object({ sessionId: id }), async ({ sessionId }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      await openSessionOrThrow(tx, sessionId);
      const items = await billItems(tx, [sessionId], true);
      if (outstanding(items as BillItem[]).total > 0) throw new AppError("ยังมียอดค้างชำระ");
      await tx.update(s.tableSessions).set({ status: "closed", closedAt: new Date(), closedBy: acc.id }).where(eq(s.tableSessions.id, sessionId));
      await audit(tx, acc, "table.close", { type: "table_session", id: sessionId });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.moveSession": proc("admin", z.object({ sessionId: id, toTableId: id }), async ({ sessionId, toTableId }, ctx) => {
    const acc = requireAccount(ctx);
    try {
      await ctx.db.transaction(async (tx) => {
        const sess = await openSessionOrThrow(tx, sessionId);
        const [t] = await tx.select().from(s.diningTables).where(eq(s.diningTables.id, toTableId));
        if (!t || !t.isActive) throw new AppError("ไม่พบโต๊ะ", 404);
        await tx.update(s.tableSessions).set({ tableId: toTableId, lastActivityAt: new Date() }).where(eq(s.tableSessions.id, sessionId));
        await audit(tx, acc, "table.move", { type: "table_session", id: sessionId }, { from: sess.tableId, to: toTableId });
        await bumpLive(tx);
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("โต๊ะปลายทางมีลูกค้าอยู่");
      throw e;
    }
    return { ok: true };
  }),

  "admin.touchSession": proc("admin", z.object({ sessionId: id }), async ({ sessionId }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      await openSessionOrThrow(tx, sessionId);
      await tx.update(s.tableSessions).set({ lastActivityAt: new Date() }).where(eq(s.tableSessions.id, sessionId));
      await audit(tx, acc, "table.extend", { type: "table_session", id: sessionId });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.blockDevice": proc(
    "admin",
    z.object({ deviceId: z.string().uuid(), reason: requiredText(200, "กรุณาใส่เหตุผล"), note: shortText(1000).default(""), tableId: id.optional() }),
    async ({ deviceId, reason, note, tableId }, ctx) => {
      const acc = requireAccount(ctx);
      await ctx.db.transaction(async (tx) => {
        const [d] = await tx.select().from(s.devices).where(eq(s.devices.id, deviceId));
        if (!d) throw new AppError("ไม่พบเครื่อง", 404);
        const [existing] = await tx
          .select({ id: s.deviceBlocks.id })
          .from(s.deviceBlocks)
          .where(and(eq(s.deviceBlocks.deviceId, deviceId), isNull(s.deviceBlocks.unblockedAt)));
        if (existing) throw new AppError("เครื่องนี้ถูกบล็อกอยู่แล้ว");
        const [b] = await tx
          .insert(s.deviceBlocks)
          .values({ deviceId, reason, note, ipAtBlock: d.lastIp, userAgentAtBlock: d.userAgent, tableId: tableId ?? null, blockedBy: acc.id })
          .returning();
        await audit(tx, acc, "device.block", { type: "device_block", id: b.id }, { reason });
        await bumpLive(tx);
      });
      return { ok: true };
    },
  ),
};
