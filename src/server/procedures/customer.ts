import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB, DBorTx } from "@/db";
import * as s from "@/db/schema";
import { priceItem, type Selections } from "@/lib/pricing";
import { isIdle, isWithinSellWindows } from "@/lib/time";
import { AppError, bumpLive, getSettings, isUniqueViolation, proc, type Ctx } from "../core";
import { loadGroups, loadMenu } from "../menu-data";
import { notify } from "../push";

export const DEVICE_COOKIE = "indy_did";

type Resolved =
  | { kind: "invalid" }
  | { kind: "expired"; table: typeof s.diningTables.$inferSelect }
  | { kind: "table"; table: typeof s.diningTables.$inferSelect; session: typeof s.tableSessions.$inferSelect | null };

export async function resolveToken(db: DBorTx, tok: string, qrMode: "fixed" | "per_session"): Promise<Resolved> {
  if (!tok || tok.length > 64) return { kind: "invalid" };
  if (qrMode === "fixed") {
    const [table] = await db.select().from(s.diningTables).where(and(eq(s.diningTables.qrToken, tok), eq(s.diningTables.isActive, true)));
    if (!table) return { kind: "invalid" };
    const [session] = await db
      .select()
      .from(s.tableSessions)
      .where(and(eq(s.tableSessions.tableId, table.id), eq(s.tableSessions.status, "open")));
    return { kind: "table", table, session: session ?? null };
  }
  const [row] = await db
    .select({ session: s.tableSessions, table: s.diningTables })
    .from(s.tableSessions)
    .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
    .where(eq(s.tableSessions.qrToken, tok));
  if (!row) return { kind: "invalid" };
  if (row.session.status !== "open") return { kind: "expired", table: row.table };
  return { kind: "table", table: row.table, session: row.session };
}

async function activeDeviceBlock(db: DBorTx, deviceId: string | null) {
  if (!deviceId) return null;
  const [b] = await db
    .select()
    .from(s.deviceBlocks)
    .where(and(eq(s.deviceBlocks.deviceId, deviceId), isNull(s.deviceBlocks.unblockedAt)))
    .orderBy(desc(s.deviceBlocks.blockedAt))
    .limit(1);
  return b ?? null;
}

async function activeIpBlock(db: DBorTx, ip: string | null) {
  if (!ip) return null;
  const [b] = await db
    .select()
    .from(s.ipBlocks)
    .where(and(eq(s.ipBlocks.ip, ip), gt(s.ipBlocks.expiresAt, new Date())))
    .limit(1);
  return b ?? null;
}

async function raiseAlert(db: DB, a: { deviceId: string; blockId: number; kind: "blocked" | "possible_match"; tableId: number | null; ip: string | null }) {
  const since = new Date(Date.now() - 30 * 60_000);
  const [dupe] = await db
    .select({ id: s.blockAlerts.id })
    .from(s.blockAlerts)
    .where(and(eq(s.blockAlerts.deviceId, a.deviceId), eq(s.blockAlerts.kind, a.kind), gt(s.blockAlerts.createdAt, since)))
    .limit(1);
  if (dupe) return;
  await db.insert(s.blockAlerts).values(a);
  await bumpLive(db);
  const [info] = await db
    .select({ reason: s.deviceBlocks.reason, table: s.diningTables.name })
    .from(s.deviceBlocks)
    .leftJoin(s.diningTables, a.tableId ? eq(s.diningTables.id, a.tableId) : sql`false`)
    .where(eq(s.deviceBlocks.id, a.blockId));
  notify(
    db,
    { kind: "alerts", admins: true },
    {
      title: a.kind === "blocked" ? `⛔ เครื่องที่ถูกบล็อกสแกน · ${info?.table ?? "-"}` : `⚠️ อาจเป็นเครื่องที่เคยถูกบล็อก · ${info?.table ?? "-"}`,
      body: info?.reason ? `เหตุผลที่บล็อก: ${info.reason}` : "เปิดหน้าร้านเพื่อดูรายละเอียด",
      url: "/admin",
      tag: `alert-${a.deviceId}`,
      sticky: a.kind === "blocked",
    },
  );
}

/** Ensures the browser has a device id cookie and records it. Returns the id. */
async function touchDevice(ctx: Ctx): Promise<string> {
  let did = ctx.cookies.get(DEVICE_COOKIE);
  if (!did || !/^[0-9a-f-]{36}$/.test(did)) {
    did = randomUUID();
    ctx.cookies.set(DEVICE_COOKIE, did, { maxAge: 60 * 60 * 24 * 730, httpOnly: true });
  }
  await ctx.db
    .insert(s.devices)
    .values({ id: did, lastIp: ctx.ip, userAgent: ctx.userAgent })
    .onConflictDoUpdate({ target: s.devices.id, set: { lastSeenAt: new Date(), lastIp: ctx.ip, userAgent: ctx.userAgent } });
  return did;
}

async function sessionItems(db: DBorTx, sessionId: number) {
  return db
    .select({
      id: s.orderItems.id,
      name: s.orderItems.nameSnapshot,
      options: s.orderItems.optionsSnapshot,
      unitPrice: s.orderItems.unitPrice,
      qty: s.orderItems.qty,
      note: s.orderItems.note,
      status: s.orderItems.status,
      createdAt: s.orderItems.createdAt,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(eq(s.orders.tableSessionId, sessionId))
    .orderBy(desc(s.orderItems.createdAt), asc(s.orderItems.id));
}

export type CustomerStatus = "ok" | "not_open" | "expired" | "idle" | "invalid" | "blocked";

export const customerProcedures = {
  "customer.state": proc("public", z.object({ token: z.string(), initial: z.boolean().optional() }), async ({ token, initial }, ctx) => {
    const { db } = ctx;
    const settings = await getSettings(db);
    const base = {
      shop: { name: settings.shopName, branch: settings.branchName },
      pollSec: settings.pollCustomerSec,
      version: settings.liveVersion,
    };
    const r = await resolveToken(db, token, settings.qrMode);
    if (r.kind === "invalid") return { ...base, status: "invalid" as CustomerStatus, table: null, menu: null, items: [] };

    const deviceId = initial ? await touchDevice(ctx) : (ctx.cookies.get(DEVICE_COOKIE) ?? null);
    const tableId = r.table.id;

    const block = await activeDeviceBlock(db, deviceId);
    if (block && deviceId) {
      await raiseAlert(db, { deviceId, blockId: block.id, kind: "blocked", tableId, ip: ctx.ip });
      return { ...base, status: "blocked" as CustomerStatus, table: { name: r.table.name }, menu: null, items: [] };
    }
    if (await activeIpBlock(db, ctx.ip)) {
      return { ...base, status: "blocked" as CustomerStatus, table: { name: r.table.name }, menu: null, items: [] };
    }
    if (initial && deviceId && ctx.ip && ctx.userAgent) {
      const [match] = await db
        .select({ id: s.deviceBlocks.id })
        .from(s.deviceBlocks)
        .where(
          and(
            isNull(s.deviceBlocks.unblockedAt),
            eq(s.deviceBlocks.ipAtBlock, ctx.ip),
            eq(s.deviceBlocks.userAgentAtBlock, ctx.userAgent),
            gt(s.deviceBlocks.blockedAt, new Date(Date.now() - 7 * 86400_000)),
          ),
        )
        .limit(1);
      if (match) await raiseAlert(db, { deviceId, blockId: match.id, kind: "possible_match", tableId, ip: ctx.ip });
    }

    const menu = await loadMenu(db, { forCustomer: true });
    const menuOut = { categories: menu.categories, groups: menu.groups };
    if (r.kind === "expired") return { ...base, status: "expired" as CustomerStatus, table: { name: r.table.name }, menu: menuOut, items: [] };
    if (!r.session) return { ...base, status: "not_open" as CustomerStatus, table: { name: r.table.name }, menu: menuOut, items: [] };

    const items = await sessionItems(db, r.session.id);
    const status: CustomerStatus = isIdle(r.session.lastActivityAt, settings.idleHours) ? "idle" : "ok";
    return { ...base, status, table: { name: r.table.name }, menu: menuOut, items };
  }),

  "customer.order": proc(
    "public",
    z.object({
      token: z.string(),
      idempotencyKey: z.string().min(8).max(64),
      items: z
        .array(
          z.object({
            menuItemId: z.number().int().positive(),
            qty: z.number().int().min(1).max(20),
            note: z.string().trim().max(120).default(""),
            selections: z.record(z.string(), z.record(z.string(), z.number().int().min(0).max(20))).default({}),
          }),
        )
        .min(1, "ตะกร้าว่าง")
        .max(30),
    }),
    async (input, ctx) => {
      const deviceId = ctx.cookies.get(DEVICE_COOKIE) ?? null;
      if (!deviceId) throw new AppError("กรุณาโหลดหน้าใหม่อีกครั้ง");

      const existing = await findOrderByKey(ctx.db, input.idempotencyKey);
      if (existing) return { orderId: existing };

      try {
        const placed = await ctx.db.transaction(async (tx) => {
          const settings = await getSettings(tx);
          const r = await resolveToken(tx, input.token, settings.qrMode);
          if (r.kind === "invalid") throw new AppError("QR นี้ใช้ไม่ได้แล้ว");
          if (r.kind === "expired") throw new AppError("รอบนี้ปิดแล้ว กรุณาแจ้งพนักงาน");
          if (!r.session) throw new AppError("โต๊ะยังไม่เปิด กรุณาแจ้งพนักงาน");
          const session = r.session;
          if (isIdle(session.lastActivityAt, settings.idleHours)) throw new AppError("หมดเวลาสั่ง กรุณาแจ้งพนักงาน");
          if (await activeDeviceBlock(tx, deviceId)) throw new AppError("ไม่สามารถสั่งอาหารได้ กรุณาติดต่อพนักงาน", 403);
          if (await activeIpBlock(tx, ctx.ip)) throw new AppError("ไม่สามารถสั่งอาหารได้ กรุณาติดต่อพนักงาน", 403);

          const [{ n: recent }] = await tx
            .select({ n: count() })
            .from(s.orders)
            .where(and(eq(s.orders.deviceId, deviceId), gt(s.orders.createdAt, new Date(Date.now() - 5 * 60_000))));
          if (recent >= settings.rateOrdersPer5Min) throw new AppError("สั่งถี่เกินไป กรุณารอสักครู่");

          const [{ pending }] = await tx
            .select({ pending: sql<number>`coalesce(sum(${s.orderItems.qty}), 0)::int` })
            .from(s.orderItems)
            .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
            .where(and(eq(s.orders.tableSessionId, session.id), inArray(s.orderItems.status, ["new", "cooking"])));
          const adding = input.items.reduce((a, i) => a + i.qty, 0);
          if (pending + adding > settings.maxPendingItemsPerTable) throw new AppError("มีรายการรอทำเยอะเกินไป กรุณารอสักครู่");

          const ids = [...new Set(input.items.map((i) => i.menuItemId))];
          const menuRows = await tx
            .select({ item: s.menuItems, catActive: s.categories.isActive, kitchenActive: s.kitchens.isActive })
            .from(s.menuItems)
            .innerJoin(s.categories, eq(s.categories.id, s.menuItems.categoryId))
            .innerJoin(s.kitchens, eq(s.kitchens.id, s.menuItems.kitchenId))
            .where(inArray(s.menuItems.id, ids));
          const links = await tx.select().from(s.menuItemOptionGroups).where(inArray(s.menuItemOptionGroups.menuItemId, ids)).orderBy(asc(s.menuItemOptionGroups.sort));
          const groups = await loadGroups(tx, [...new Set(links.map((l) => l.groupId))]);

          const rows: (typeof s.orderItems.$inferInsert)[] = [];
          for (const line of input.items) {
            const m = menuRows.find((x) => x.item.id === line.menuItemId);
            if (!m || !m.catActive || !m.kitchenActive || m.item.status === "hidden") throw new AppError("มีเมนูที่ไม่มีแล้ว กรุณาลองใหม่");
            if (m.item.status === "sold_out") throw new AppError(`${m.item.name} หมดแล้ว`);
            if (!isWithinSellWindows(m.item.sellWindows)) throw new AppError(`${m.item.name} ไม่อยู่ในช่วงเวลาขาย`);
            const itemGroups = links.filter((l) => l.menuItemId === m.item.id).map((l) => groups.get(l.groupId)!).filter(Boolean);
            const priced = priceItem(m.item.basePrice, itemGroups, line.selections as Selections);
            if (!priced.ok) throw new AppError(`${m.item.name}: ${priced.error}`);
            rows.push({
              orderId: 0,
              menuItemId: m.item.id,
              kitchenId: m.item.kitchenId,
              nameSnapshot: m.item.name,
              optionsSnapshot: priced.snapshot,
              unitPrice: priced.unitPrice,
              qty: line.qty,
              note: line.note,
            });
          }

          const [order] = await tx
            .insert(s.orders)
            .values({ tableSessionId: session.id, deviceId, ip: ctx.ip, userAgent: ctx.userAgent, idempotencyKey: input.idempotencyKey })
            .returning();
          await tx.insert(s.orderItems).values(rows.map((r) => ({ ...r, orderId: order.id })));
          await tx.update(s.tableSessions).set({ lastActivityAt: new Date() }).where(eq(s.tableSessions.id, session.id));
          await bumpLive(tx);
          return { orderId: order.id, sessionId: session.id, tableName: r.table.name, rows };
        });
        announceOrder(ctx.db, placed);
        return { orderId: placed.orderId };
      } catch (err) {
        if (isUniqueViolation(err)) {
          const again = await findOrderByKey(ctx.db, input.idempotencyKey);
          if (again) return { orderId: again };
        }
        throw err;
      }
    },
  ),
};

/** Push notification to the kitchens that must cook it and to the owner/cashier. */
function announceOrder(db: DB, o: { orderId: number; sessionId: number; tableName: string; rows: { kitchenId: number; nameSnapshot: string; qty: number }[] }) {
  const line = (rs: typeof o.rows) => rs.map((r) => `${r.nameSnapshot} ×${r.qty}`).join(" · ");
  for (const kitchenId of new Set(o.rows.map((r) => r.kitchenId))) {
    const mine = o.rows.filter((r) => r.kitchenId === kitchenId);
    notify(db, { kind: "orders", kitchenIds: [kitchenId] }, { title: `🔔 ออเดอร์ใหม่ · ${o.tableName}`, body: line(mine), url: "/kitchen", tag: `order-${o.orderId}-${kitchenId}`, sticky: true });
  }
  notify(db, { kind: "orders", admins: true }, { title: `🧾 ${o.tableName} สั่งเพิ่ม`, body: line(o.rows), url: `/admin/s/${o.sessionId}`, tag: `order-${o.orderId}` });
}

async function findOrderByKey(db: DBorTx, key: string) {
  const [o] = await db.select({ id: s.orders.id }).from(s.orders).where(eq(s.orders.idempotencyKey, key));
  return o?.id ?? null;
}
