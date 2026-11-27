import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { bangkokDayRange } from "@/lib/time";
import { AppError, audit, bumpLive, getSettings, id, isUniqueViolation, proc, requireAccount, requiredText, shortText, token } from "../core";
import { hashPassword } from "../auth";
import { loadMenu } from "../menu-data";

const money = z.number().int().min(0).max(10_000_000);
const hhmm = z.string().regex(/^([01]\d|2[0-4]):[0-5]\d$/, "เวลาไม่ถูกต้อง");

export const manageProcedures = {
  /* ---------------- tables ---------------- */
  "admin.tables": proc("admin", z.object({}).optional(), async (_i, ctx) => {
    const settings = await getSettings(ctx.db);
    const tables = await ctx.db.select().from(s.diningTables).orderBy(asc(s.diningTables.sort), asc(s.diningTables.id));
    return { tables, qrMode: settings.qrMode, shopName: settings.shopName };
  }),

  "admin.tableSave": proc(
    "admin",
    z.object({ id: id.optional(), name: requiredText(40, "กรุณาใส่ชื่อโต๊ะ"), sort: z.number().int().default(0), isActive: z.boolean().default(true) }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      return ctx.db.transaction(async (tx) => {
        if (input.id) {
          if (!input.isActive) {
            const [open] = await tx.select({ id: s.tableSessions.id }).from(s.tableSessions).where(and(eq(s.tableSessions.tableId, input.id), eq(s.tableSessions.status, "open")));
            if (open) throw new AppError("โต๊ะนี้มีลูกค้าอยู่");
          }
          await tx.update(s.diningTables).set({ name: input.name, sort: input.sort, isActive: input.isActive }).where(eq(s.diningTables.id, input.id));
          await audit(tx, acc, "table.update", { type: "table", id: input.id }, input);
          await bumpLive(tx);
          return { id: input.id };
        }
        const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${s.diningTables.sort}),0)::int` }).from(s.diningTables);
        const [t] = await tx.insert(s.diningTables).values({ name: input.name, sort: input.sort || max + 1, isActive: input.isActive, qrToken: token(16) }).returning();
        await audit(tx, acc, "table.create", { type: "table", id: t.id }, { name: t.name });
        await bumpLive(tx);
        return { id: t.id };
      });
    },
  ),

  "admin.tableDelete": proc("admin", z.object({ id }), async ({ id: tableId }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(s.tableSessions).where(eq(s.tableSessions.tableId, tableId));
      if (n > 0) {
        const [open] = await tx.select({ id: s.tableSessions.id }).from(s.tableSessions).where(and(eq(s.tableSessions.tableId, tableId), eq(s.tableSessions.status, "open")));
        if (open) throw new AppError("โต๊ะนี้มีลูกค้าอยู่");
        await tx.update(s.diningTables).set({ isActive: false }).where(eq(s.diningTables.id, tableId));
      } else {
        await tx.delete(s.diningTables).where(eq(s.diningTables.id, tableId));
      }
      await audit(tx, acc, "table.delete", { type: "table", id: tableId });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.tableRegenerate": proc("admin", z.object({ id }), async ({ id: tableId }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      await tx.update(s.diningTables).set({ qrToken: token(16) }).where(eq(s.diningTables.id, tableId));
      await audit(tx, acc, "table.regenerate_qr", { type: "table", id: tableId });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  /* ---------------- menu ---------------- */
  "admin.menu": proc("admin", z.object({}).optional(), async (_i, ctx) => loadMenu(ctx.db, { forCustomer: false })),

  "admin.categorySave": proc(
    "admin",
    z.object({ id: id.optional(), name: requiredText(60, "กรุณาใส่ชื่อหมวด"), subtitle: shortText(120).default(""), sort: z.number().int().default(0), isActive: z.boolean().default(true) }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      return ctx.db.transaction(async (tx) => {
        let cid = input.id;
        if (cid) await tx.update(s.categories).set(input).where(eq(s.categories.id, cid));
        else {
          const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${s.categories.sort}),0)::int` }).from(s.categories);
          [{ id: cid }] = await tx.insert(s.categories).values({ ...input, sort: input.sort || max + 1 }).returning({ id: s.categories.id });
        }
        await audit(tx, acc, input.id ? "category.update" : "category.create", { type: "category", id: cid! }, { name: input.name });
        await bumpLive(tx);
        return { id: cid! };
      });
    },
  ),

  "admin.categoryDelete": proc("admin", z.object({ id }), async ({ id: cid }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(s.menuItems).where(eq(s.menuItems.categoryId, cid));
      if (n > 0) throw new AppError("ย้ายหรือลบเมนูในหมวดนี้ก่อน");
      await tx.delete(s.categories).where(eq(s.categories.id, cid));
      await audit(tx, acc, "category.delete", { type: "category", id: cid });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.categoryReorder": proc("admin", z.object({ ids: z.array(id).max(200) }), async ({ ids }, ctx) => {
    await ctx.db.transaction(async (tx) => {
      for (let i = 0; i < ids.length; i++) await tx.update(s.categories).set({ sort: i + 1 }).where(eq(s.categories.id, ids[i]));
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.itemSave": proc(
    "admin",
    z.object({
      id: id.optional(),
      categoryId: id,
      kitchenId: id,
      name: requiredText(80, "กรุณาใส่ชื่อเมนู"),
      description: shortText(200).default(""),
      basePrice: money,
      imageUrl: z.string().max(500).nullable().default(null),
      status: z.enum(["available", "sold_out", "hidden"]).default("available"),
      sellWindows: z.array(z.tuple([hhmm, hhmm])).max(6).nullable().default(null),
      sort: z.number().int().default(0),
      groupIds: z.array(id).max(10).default([]),
    }),
    async ({ groupIds, ...input }, ctx) => {
      const acc = requireAccount(ctx);
      return ctx.db.transaction(async (tx) => {
        const values = { ...input, sellWindows: input.sellWindows && input.sellWindows.length ? input.sellWindows : null };
        let mid = input.id;
        if (mid) {
          const [before] = await tx.select().from(s.menuItems).where(eq(s.menuItems.id, mid));
          if (!before) throw new AppError("ไม่พบเมนู", 404);
          await tx.update(s.menuItems).set(values).where(eq(s.menuItems.id, mid));
          await audit(tx, acc, "menu.update", { type: "menu_item", id: mid }, { name: input.name, priceBefore: before.basePrice, priceAfter: input.basePrice });
        } else {
          const [{ max }] = await tx
            .select({ max: sql<number>`coalesce(max(${s.menuItems.sort}),0)::int` })
            .from(s.menuItems)
            .where(eq(s.menuItems.categoryId, input.categoryId));
          [{ id: mid }] = await tx.insert(s.menuItems).values({ ...values, sort: input.sort || max + 1 }).returning({ id: s.menuItems.id });
          await audit(tx, acc, "menu.create", { type: "menu_item", id: mid! }, { name: input.name, price: input.basePrice });
        }
        await tx.delete(s.menuItemOptionGroups).where(eq(s.menuItemOptionGroups.menuItemId, mid!));
        if (groupIds.length) await tx.insert(s.menuItemOptionGroups).values([...new Set(groupIds)].map((g, i) => ({ menuItemId: mid!, groupId: g, sort: i })));
        await bumpLive(tx);
        return { id: mid! };
      });
    },
  ),

  "admin.itemDelete": proc("admin", z.object({ id }), async ({ id: mid }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      const [m] = await tx.select().from(s.menuItems).where(eq(s.menuItems.id, mid));
      if (!m) return;
      await tx.delete(s.menuItems).where(eq(s.menuItems.id, mid));
      await audit(tx, acc, "menu.delete", { type: "menu_item", id: mid }, { name: m.name });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.itemReorder": proc("admin", z.object({ ids: z.array(id).max(500) }), async ({ ids }, ctx) => {
    await ctx.db.transaction(async (tx) => {
      for (let i = 0; i < ids.length; i++) await tx.update(s.menuItems).set({ sort: i + 1 }).where(eq(s.menuItems.id, ids[i]));
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.groupSave": proc(
    "admin",
    z
      .object({
        id: id.optional(),
        name: requiredText(60, "กรุณาใส่ชื่อกลุ่ม"),
        minSelect: z.number().int().min(0).max(20),
        maxSelect: z.number().int().min(1).max(20),
        allowRepeat: z.boolean(),
        choices: z
          .array(z.object({ id: id.optional(), name: requiredText(60, "กรุณาใส่ชื่อตัวเลือก"), priceDelta: z.number().int().min(-1_000_000).max(1_000_000), isSoldOut: z.boolean().default(false) }))
          .min(1, "ต้องมีตัวเลือกอย่างน้อย 1")
          .max(40),
      })
      .refine((g) => g.minSelect <= g.maxSelect, { message: "ขั้นต่ำต้องไม่เกินสูงสุด" }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      return ctx.db.transaction(async (tx) => {
        const head = { name: input.name, minSelect: input.minSelect, maxSelect: input.maxSelect, allowRepeat: input.allowRepeat };
        let gid = input.id;
        if (gid) await tx.update(s.optionGroups).set(head).where(eq(s.optionGroups.id, gid));
        else [{ id: gid }] = await tx.insert(s.optionGroups).values(head).returning({ id: s.optionGroups.id });
        const keep = input.choices.filter((c) => c.id).map((c) => c.id!);
        await tx.delete(s.optionChoices).where(keep.length ? and(eq(s.optionChoices.groupId, gid!), sql`${s.optionChoices.id} not in ${keep}`) : eq(s.optionChoices.groupId, gid!));
        for (let i = 0; i < input.choices.length; i++) {
          const c = input.choices[i];
          const v = { name: c.name, priceDelta: c.priceDelta, isSoldOut: c.isSoldOut, sort: i };
          if (c.id) await tx.update(s.optionChoices).set(v).where(and(eq(s.optionChoices.id, c.id), eq(s.optionChoices.groupId, gid!)));
          else await tx.insert(s.optionChoices).values({ ...v, groupId: gid! });
        }
        await audit(tx, acc, input.id ? "option_group.update" : "option_group.create", { type: "option_group", id: gid! }, { name: input.name });
        await bumpLive(tx);
        return { id: gid! };
      });
    },
  ),

  "admin.groupDelete": proc("admin", z.object({ id }), async ({ id: gid }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      await tx.delete(s.optionGroups).where(eq(s.optionGroups.id, gid));
      await audit(tx, acc, "option_group.delete", { type: "option_group", id: gid });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  /* ---------------- kitchens ---------------- */
  "admin.kitchenSave": proc(
    "admin",
    z.object({ id: id.optional(), name: requiredText(60, "กรุณาใส่ชื่อครัว"), lateMinutes: z.number().int().min(1).max(240).default(15), isActive: z.boolean().default(true) }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      return ctx.db.transaction(async (tx) => {
        let kid = input.id;
        if (kid) await tx.update(s.kitchens).set(input).where(eq(s.kitchens.id, kid));
        else {
          const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${s.kitchens.sort}),0)::int` }).from(s.kitchens);
          [{ id: kid }] = await tx.insert(s.kitchens).values({ ...input, sort: max + 1 }).returning({ id: s.kitchens.id });
        }
        await audit(tx, acc, input.id ? "kitchen.update" : "kitchen.create", { type: "kitchen", id: kid! }, { name: input.name });
        await bumpLive(tx);
        return { id: kid! };
      });
    },
  ),

  "admin.kitchenDelete": proc("admin", z.object({ id }), async ({ id: kid }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(s.menuItems).where(eq(s.menuItems.kitchenId, kid));
      if (n > 0) throw new AppError("ย้ายเมนูของครัวนี้ไปครัวอื่นก่อน");
      const [{ h }] = await tx.select({ h: count() }).from(s.orderItems).where(eq(s.orderItems.kitchenId, kid));
      if (h > 0) await tx.update(s.kitchens).set({ isActive: false }).where(eq(s.kitchens.id, kid));
      else await tx.delete(s.kitchens).where(eq(s.kitchens.id, kid));
      await audit(tx, acc, "kitchen.delete", { type: "kitchen", id: kid });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  /* ---------------- accounts ---------------- */
  "admin.accounts": proc("admin", z.object({}).optional(), async (_i, ctx) => {
    const accounts = await ctx.db
      .select({ id: s.accounts.id, username: s.accounts.username, displayName: s.accounts.displayName, role: s.accounts.role, isActive: s.accounts.isActive, createdAt: s.accounts.createdAt })
      .from(s.accounts)
      .orderBy(asc(s.accounts.role), asc(s.accounts.id));
    const links = await ctx.db.select().from(s.accountKitchens);
    const kitchens = await ctx.db.select().from(s.kitchens).orderBy(asc(s.kitchens.sort));
    return { accounts: accounts.map((a) => ({ ...a, kitchenIds: links.filter((l) => l.accountId === a.id).map((l) => l.kitchenId) })), kitchens };
  }),

  "admin.accountSave": proc(
    "admin",
    z.object({
      id: id.optional(),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_.-]{3,40}$/, "ชื่อผู้ใช้: a-z 0-9 _ . - อย่างน้อย 3 ตัว"),
      displayName: requiredText(60, "กรุณาใส่ชื่อที่แสดง"),
      role: z.enum(["admin", "kitchen"]),
      kitchenIds: z.array(id).default([]),
      isActive: z.boolean().default(true),
      password: z.string().min(6, "รหัสผ่านอย่างน้อย 6 ตัว").max(200).optional(),
    }),
    async (input, ctx) => {
      const me = requireAccount(ctx);
      try {
        return await ctx.db.transaction(async (tx) => {
          let aid = input.id;
          if (aid) {
            const [before] = await tx.select().from(s.accounts).where(eq(s.accounts.id, aid));
            if (!before) throw new AppError("ไม่พบบัญชี", 404);
            const losingAdmin = before.role === "admin" && before.isActive && (input.role !== "admin" || !input.isActive);
            if (losingAdmin) {
              if (aid === me.id) throw new AppError("ลดสิทธิ์หรือปิดบัญชีตัวเองไม่ได้");
              const [{ n }] = await tx
                .select({ n: count() })
                .from(s.accounts)
                .where(and(eq(s.accounts.role, "admin"), eq(s.accounts.isActive, true), ne(s.accounts.id, aid)));
              if (n === 0) throw new AppError("ต้องมีแอดมินอย่างน้อย 1 บัญชี");
            }
            await tx
              .update(s.accounts)
              .set({
                username: input.username,
                displayName: input.displayName,
                role: input.role,
                isActive: input.isActive,
                ...(input.password ? { passwordHash: await hashPassword(input.password), mustChangePassword: true } : {}),
              })
              .where(eq(s.accounts.id, aid));
            if (!input.isActive || input.password) await tx.delete(s.authSessions).where(eq(s.authSessions.accountId, aid));
          } else {
            if (!input.password) throw new AppError("กรุณาตั้งรหัสผ่าน");
            [{ id: aid }] = await tx
              .insert(s.accounts)
              .values({ username: input.username, displayName: input.displayName, role: input.role, isActive: input.isActive, passwordHash: await hashPassword(input.password), mustChangePassword: true })
              .returning({ id: s.accounts.id });
          }
          await tx.delete(s.accountKitchens).where(eq(s.accountKitchens.accountId, aid!));
          const kids = input.role === "kitchen" ? [...new Set(input.kitchenIds)] : [];
          if (kids.length) await tx.insert(s.accountKitchens).values(kids.map((k) => ({ accountId: aid!, kitchenId: k })));
          await audit(tx, me, input.id ? "account.update" : "account.create", { type: "account", id: aid! }, {
            username: input.username,
            role: input.role,
            isActive: input.isActive,
            passwordReset: !!input.password && !!input.id,
          });
          return { id: aid! };
        });
      } catch (e) {
        if (isUniqueViolation(e)) throw new AppError("ชื่อผู้ใช้นี้มีอยู่แล้ว");
        throw e;
      }
    },
  ),

  /* ---------------- settings ---------------- */
  "admin.settings": proc("admin", z.object({}).optional(), async (_i, ctx) => getSettings(ctx.db)),

  "admin.settingsSave": proc(
    "admin",
    z.object({
      shopName: requiredText(80),
      branchName: shortText(80),
      promptpayId: z
        .string()
        .trim()
        .transform((v) => v.replace(/[^0-9]/g, ""))
        .refine((v) => v === "" || [10, 13, 15].includes(v.length), "พร้อมเพย์: เบอร์มือถือ 10 หลัก หรือเลข 13 หลัก"),
      promptpayName: shortText(80),
      qrMode: z.enum(["fixed", "per_session"]),
      idleHours: z.number().int().min(1).max(48),
      rateOrdersPer5Min: z.number().int().min(1).max(100),
      maxPendingItemsPerTable: z.number().int().min(5).max(500),
      pollStaffSec: z.number().int().min(2).max(120),
      pollCustomerSec: z.number().int().min(5).max(300),
    }),
    async (input, ctx) => {
      const acc = requireAccount(ctx);
      await ctx.db.transaction(async (tx) => {
        const before = await getSettings(tx);
        await tx.update(s.settings).set(input).where(eq(s.settings.id, 1));
        await audit(tx, acc, "settings.update", { type: "settings", id: 1 }, {
          changed: Object.keys(input).filter((k) => (before as Record<string, unknown>)[k] !== (input as Record<string, unknown>)[k]),
        });
        await bumpLive(tx);
      });
      return { ok: true };
    },
  ),

  /* ---------------- blocks ---------------- */
  "admin.blocks": proc("admin", z.object({}).optional(), async (_i, ctx) => {
    const blocker = sql<string>`(select display_name from accounts a where a.id = ${s.deviceBlocks.blockedBy})`;
    const blocks = await ctx.db
      .select({
        id: s.deviceBlocks.id,
        deviceId: s.deviceBlocks.deviceId,
        reason: s.deviceBlocks.reason,
        note: s.deviceBlocks.note,
        ip: s.deviceBlocks.ipAtBlock,
        userAgent: s.deviceBlocks.userAgentAtBlock,
        tableName: s.diningTables.name,
        blockedAt: s.deviceBlocks.blockedAt,
        blockedBy: blocker,
        unblockedAt: s.deviceBlocks.unblockedAt,
        scans: sql<number>`(select count(*)::int from block_alerts ba where ba.block_id = ${s.deviceBlocks.id})`,
      })
      .from(s.deviceBlocks)
      .leftJoin(s.diningTables, eq(s.diningTables.id, s.deviceBlocks.tableId))
      .orderBy(desc(s.deviceBlocks.blockedAt))
      .limit(200);
    const alerts = await ctx.db
      .select({ id: s.blockAlerts.id, blockId: s.blockAlerts.blockId, kind: s.blockAlerts.kind, tableName: s.diningTables.name, createdAt: s.blockAlerts.createdAt, ip: s.blockAlerts.ip })
      .from(s.blockAlerts)
      .leftJoin(s.diningTables, eq(s.diningTables.id, s.blockAlerts.tableId))
      .orderBy(desc(s.blockAlerts.createdAt))
      .limit(100);
    const ipBlocks = await ctx.db.select().from(s.ipBlocks).where(gte(s.ipBlocks.expiresAt, new Date())).orderBy(desc(s.ipBlocks.blockedAt));
    return { blocks, alerts, ipBlocks };
  }),

  "admin.unblock": proc("admin", z.object({ blockId: id }), async ({ blockId }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      await tx.update(s.deviceBlocks).set({ unblockedAt: new Date(), unblockedBy: acc.id }).where(and(eq(s.deviceBlocks.id, blockId), isNull(s.deviceBlocks.unblockedAt)));
      await tx.update(s.blockAlerts).set({ acknowledgedAt: new Date(), acknowledgedBy: acc.id }).where(and(eq(s.blockAlerts.blockId, blockId), isNull(s.blockAlerts.acknowledgedAt)));
      await audit(tx, acc, "device.unblock", { type: "device_block", id: blockId });
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.ackAlert": proc("admin", z.object({ alertId: id }), async ({ alertId }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.transaction(async (tx) => {
      await tx.update(s.blockAlerts).set({ acknowledgedAt: new Date(), acknowledgedBy: acc.id }).where(eq(s.blockAlerts.id, alertId));
      await bumpLive(tx);
    });
    return { ok: true };
  }),

  "admin.blockIp": proc(
    "admin",
    z.object({ ip: z.string().trim().min(3).max(64), hours: z.number().int().min(1).max(24), reason: requiredText(200, "กรุณาใส่เหตุผล") }),
    async ({ ip, hours, reason }, ctx) => {
      const acc = requireAccount(ctx);
      await ctx.db.transaction(async (tx) => {
        await tx.insert(s.ipBlocks).values({ ip, reason, blockedBy: acc.id, expiresAt: new Date(Date.now() + hours * 3600_000) });
        await audit(tx, acc, "ip.block", { type: "ip", id: ip }, { hours, reason });
      });
      return { ok: true };
    },
  ),

  "admin.unblockIp": proc("admin", z.object({ id }), async ({ id: bid }, ctx) => {
    const acc = requireAccount(ctx);
    await ctx.db.update(s.ipBlocks).set({ expiresAt: new Date() }).where(eq(s.ipBlocks.id, bid));
    await audit(ctx.db, acc, "ip.unblock", { type: "ip_block", id: bid });
    return { ok: true };
  }),

  /* ---------------- reports ---------------- */
  "admin.report": proc(
    "admin",
    z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    async ({ from, to }, ctx) => {
      const start = bangkokDayRange(from).start;
      const end = bangkokDayRange(to).end;
      if (end <= start) throw new AppError("ช่วงวันที่ไม่ถูกต้อง");
      const inRange = and(gte(s.payments.createdAt, start), lt(s.payments.createdAt, end));
      const bkkDay = sql<string>`to_char(${s.payments.createdAt} at time zone 'Asia/Bangkok', 'YYYY-MM-DD')`;

      const byDay = await ctx.db
        .select({
          day: bkkDay,
          cash: sql<number>`coalesce(sum(case when ${s.payments.method} = 'cash' then ${s.payments.amount} end),0)::int`,
          transfer: sql<number>`coalesce(sum(case when ${s.payments.method} = 'transfer' then ${s.payments.amount} end),0)::int`,
          bills: sql<number>`count(distinct ${s.payments.tableSessionId})::int`,
        })
        .from(s.payments)
        .where(and(inRange, isNull(s.payments.voidedAt)))
        .groupBy(bkkDay)
        .orderBy(bkkDay);

      const top = await ctx.db
        .select({
          name: s.orderItems.nameSnapshot,
          qty: sql<number>`sum(${s.paymentItems.qty})::int`,
          amount: sql<number>`sum(${s.paymentItems.amount})::int`,
        })
        .from(s.paymentItems)
        .innerJoin(s.payments, eq(s.payments.id, s.paymentItems.paymentId))
        .innerJoin(s.orderItems, eq(s.orderItems.id, s.paymentItems.orderItemId))
        .where(and(inRange, isNull(s.payments.voidedAt)))
        .groupBy(s.orderItems.nameSnapshot)
        .orderBy(desc(sql`sum(${s.paymentItems.qty})`))
        .limit(15);

      const slips = await ctx.db
        .select({
          id: s.payments.id,
          amount: s.payments.amount,
          slipUrl: s.payments.slipUrl,
          slipVerified: s.payments.slipVerified,
          createdAt: s.payments.createdAt,
          voidedAt: s.payments.voidedAt,
          tableName: s.diningTables.name,
        })
        .from(s.payments)
        .innerJoin(s.tableSessions, eq(s.tableSessions.id, s.payments.tableSessionId))
        .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
        .where(and(inRange, eq(s.payments.method, "transfer")))
        .orderBy(desc(s.payments.createdAt))
        .limit(300);

      const cancelled = await ctx.db
        .select({
          id: s.orderItems.id,
          name: s.orderItems.nameSnapshot,
          qty: s.orderItems.qty,
          amount: sql<number>`(${s.orderItems.qty} * ${s.orderItems.unitPrice})::int`,
          reason: s.orderItems.cancelReason,
          at: s.orderItems.cancelledAt,
          by: s.accounts.displayName,
          tableName: s.diningTables.name,
        })
        .from(s.orderItems)
        .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
        .innerJoin(s.tableSessions, eq(s.tableSessions.id, s.orders.tableSessionId))
        .innerJoin(s.diningTables, eq(s.diningTables.id, s.tableSessions.tableId))
        .leftJoin(s.accounts, eq(s.accounts.id, s.orderItems.cancelledBy))
        .where(and(isNotNull(s.orderItems.cancelledAt), gte(s.orderItems.cancelledAt, start), lt(s.orderItems.cancelledAt, end)))
        .orderBy(desc(s.orderItems.cancelledAt))
        .limit(300);

      const voided = await ctx.db
        .select({ id: s.payments.id, amount: s.payments.amount, method: s.payments.method, reason: s.payments.voidReason, at: s.payments.voidedAt })
        .from(s.payments)
        .where(and(inRange, isNotNull(s.payments.voidedAt)))
        .orderBy(desc(s.payments.voidedAt));

      const cash = byDay.reduce((a, d) => a + d.cash, 0);
      const transfer = byDay.reduce((a, d) => a + d.transfer, 0);
      const bills = byDay.reduce((a, d) => a + d.bills, 0);
      return { totals: { cash, transfer, total: cash + transfer, bills }, byDay, top, slips, cancelled, voided };
    },
  ),

  "admin.audit": proc("admin", z.object({ limit: z.number().int().min(1).max(500).default(200) }), async ({ limit }, ctx) => {
    const rows = await ctx.db
      .select({ id: s.auditLogs.id, action: s.auditLogs.action, detail: s.auditLogs.detail, createdAt: s.auditLogs.createdAt, targetType: s.auditLogs.targetType, targetId: s.auditLogs.targetId, by: s.accounts.displayName })
      .from(s.auditLogs)
      .leftJoin(s.accounts, eq(s.accounts.id, s.auditLogs.accountId))
      .orderBy(desc(s.auditLogs.createdAt))
      .limit(limit);
    return { rows };
  }),

  "admin.tableNames": proc("admin", z.object({ ids: z.array(id).max(500) }), async ({ ids }, ctx) => {
    if (!ids.length) return [];
    return ctx.db.select({ id: s.diningTables.id, name: s.diningTables.name }).from(s.diningTables).where(inArray(s.diningTables.id, ids));
  }),
};
