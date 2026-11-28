import "server-only";
import { and, asc, desc, eq, gt, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import type { DBorTx } from "@/db";
import * as s from "@/db/schema";
import { AppError, audit, bumpLive, getSettings, proc, requireAccount, type Account } from "../core";
import { loadGroups } from "../menu-data";

async function allowedKitchens(db: DBorTx, acc: Account) {
  const all = await db.select().from(s.kitchens).orderBy(asc(s.kitchens.sort), asc(s.kitchens.id));
  const active = all.filter((k) => k.isActive);
  return acc.role === "admin" ? active : active.filter((k) => acc.kitchenIds.includes(k.id));
}

export const kitchenProcedures = {
  "kitchen.board": proc("kitchen", z.object({}).optional(), async (_i, ctx) => {
    const acc = requireAccount(ctx);
    const kitchens = await allowedKitchens(ctx.db, acc);
    const settings = await getSettings(ctx.db);
    const kids = kitchens.map((k) => k.id);
    if (!kids.length) return { kitchens, tickets: [], version: settings.liveVersion, pollSec: settings.pollStaffSec };

    const cols = {
      id: s.orderItems.id,
      orderId: s.orderItems.orderId,
      kitchenId: s.orderItems.kitchenId,
      name: s.orderItems.nameSnapshot,
      options: s.orderItems.optionsSnapshot,
      qty: s.orderItems.qty,
      note: s.orderItems.note,
      status: s.orderItems.status,
      createdAt: s.orderItems.createdAt,
      updatedAt: s.orderItems.updatedAt,
      tableName: s.diningTables.name,
      imageUrl: s.menuItems.imageUrl,
    };
    const base = () =>
      ctx.db
        .select(cols)
        .from(s.orderItems)
        .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
        .innerJoin(s.tableSessions, eq(s.tableSessions.id, s.orders.tableSessionId))
        .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
        .leftJoin(s.menuItems, eq(s.menuItems.id, s.orderItems.menuItemId));

    const active = await base()
      .where(and(inArray(s.orderItems.kitchenId, kids), inArray(s.orderItems.status, ["new", "cooking"])))
      .orderBy(asc(s.orderItems.createdAt), asc(s.orderItems.id));
    const activeOrderIds = [...new Set(active.map((a) => a.orderId))];
    // items of the same tickets that are already done/cancelled, so a ticket shows complete
    const siblings = activeOrderIds.length
      ? await base().where(and(inArray(s.orderItems.orderId, activeOrderIds), inArray(s.orderItems.kitchenId, kids), inArray(s.orderItems.status, ["done", "cancelled"])))
      : [];
    const recentDone = await base()
      .where(and(inArray(s.orderItems.kitchenId, kids), eq(s.orderItems.status, "done"), gt(s.orderItems.updatedAt, new Date(Date.now() - 3 * 3600_000))))
      .orderBy(desc(s.orderItems.updatedAt))
      .limit(150);

    type Row = (typeof active)[number];
    const tickets = new Map<string, { key: string; orderId: number; kitchenId: number; tableName: string; createdAt: Date; items: Row[] }>();
    for (const r of [...active, ...siblings, ...recentDone]) {
      const key = `${r.orderId}:${r.kitchenId}`;
      const t = tickets.get(key) ?? { key, orderId: r.orderId, kitchenId: r.kitchenId, tableName: r.tableName, createdAt: r.createdAt, items: [] };
      if (!t.items.some((x) => x.id === r.id)) t.items.push(r);
      if (r.createdAt < t.createdAt) t.createdAt = r.createdAt;
      tickets.set(key, t);
    }
    const list = [...tickets.values()].map((t) => ({ ...t, items: t.items.sort((a, b) => a.id - b.id) }));
    return { kitchens, tickets: list, version: settings.liveVersion, pollSec: settings.pollStaffSec };
  }),

  "kitchen.setStatus": proc(
    "kitchen",
    z.object({ itemIds: z.array(z.number().int().positive()).min(1).max(100), status: z.enum(["new", "cooking", "done"]) }),
    async ({ itemIds, status }, ctx) => {
      const acc = requireAccount(ctx);
      const kids = (await allowedKitchens(ctx.db, acc)).map((k) => k.id);
      if (!kids.length) throw new AppError("บัญชีนี้ยังไม่ได้ผูกครัว", 403);
      await ctx.db.transaction(async (tx) => {
        await tx
          .update(s.orderItems)
          .set({ status, updatedAt: new Date() })
          .where(and(inArray(s.orderItems.id, itemIds), inArray(s.orderItems.kitchenId, kids), ne(s.orderItems.status, "cancelled")));
        await bumpLive(tx);
      });
      return { ok: true };
    },
  ),

  "kitchen.stock": proc("kitchen", z.object({}).optional(), async (_i, ctx) => {
    const acc = requireAccount(ctx);
    const kids = (await allowedKitchens(ctx.db, acc)).map((k) => k.id);
    if (!kids.length) return { items: [], groups: [] };
    const items = await ctx.db
      .select({ id: s.menuItems.id, name: s.menuItems.name, status: s.menuItems.status, kitchenId: s.menuItems.kitchenId, category: s.categories.name })
      .from(s.menuItems)
      .innerJoin(s.categories, eq(s.categories.id, s.menuItems.categoryId))
      .where(and(inArray(s.menuItems.kitchenId, kids), ne(s.menuItems.status, "hidden")))
      .orderBy(asc(s.categories.sort), asc(s.menuItems.sort));
    const links = items.length
      ? await ctx.db.select().from(s.menuItemOptionGroups).where(inArray(s.menuItemOptionGroups.menuItemId, items.map((i) => i.id)))
      : [];
    const groups = await loadGroups(ctx.db, [...new Set(links.map((l) => l.groupId))]);
    return { items, groups: [...groups.values()] };
  }),

  "kitchen.setItemStock": proc("kitchen", z.object({ menuItemId: z.number().int().positive(), soldOut: z.boolean() }), async ({ menuItemId, soldOut }, ctx) => {
    const acc = requireAccount(ctx);
    const kids = (await allowedKitchens(ctx.db, acc)).map((k) => k.id);
    await ctx.db.transaction(async (tx) => {
      const [m] = await tx.select().from(s.menuItems).where(eq(s.menuItems.id, menuItemId));
      if (!m || !kids.includes(m.kitchenId)) throw new AppError("ไม่มีสิทธิ์", 403);
      if (m.status === "hidden") throw new AppError("เมนูนี้ถูกซ่อนอยู่");
      await tx.update(s.menuItems).set({ status: soldOut ? "sold_out" : "available" }).where(eq(s.menuItems.id, menuItemId));
      await audit(tx, acc, soldOut ? "menu.sold_out" : "menu.available", { type: "menu_item", id: menuItemId }, { name: m.name });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "kitchen.setChoiceStock": proc("kitchen", z.object({ choiceId: z.number().int().positive(), soldOut: z.boolean() }), async ({ choiceId, soldOut }, ctx) => {
    const acc = requireAccount(ctx);
    const kids = (await allowedKitchens(ctx.db, acc)).map((k) => k.id);
    await ctx.db.transaction(async (tx) => {
      const [c] = await tx.select().from(s.optionChoices).where(eq(s.optionChoices.id, choiceId));
      if (!c) throw new AppError("ไม่พบตัวเลือก", 404);
      if (acc.role !== "admin") {
        const used = await tx
          .select({ k: s.menuItems.kitchenId })
          .from(s.menuItemOptionGroups)
          .innerJoin(s.menuItems, eq(s.menuItems.id, s.menuItemOptionGroups.menuItemId))
          .where(eq(s.menuItemOptionGroups.groupId, c.groupId));
        if (!used.some((u) => kids.includes(u.k))) throw new AppError("ไม่มีสิทธิ์", 403);
      }
      await tx.update(s.optionChoices).set({ isSoldOut: soldOut }).where(eq(s.optionChoices.id, choiceId));
      await audit(tx, acc, soldOut ? "choice.sold_out" : "choice.available", { type: "option_choice", id: choiceId }, { name: c.name });
      await bumpLive(tx);
    });
    return { ok: true };
  }),
};
