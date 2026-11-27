import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.SEED_ADMIN_PASSWORD = "test-pass-123";

import { getDb, type DB } from "@/db";
import * as s from "@/db/schema";
import type { Account, Ctx } from "./core";
import { registry } from "./registry";

type Reg = typeof registry;
let db: DB;
let admin: Account;

function makeCtx(account: Account | null, jar = new Map<string, string>(), ip = "10.0.0.1", ua = "test-agent"): Ctx {
  return {
    db,
    account,
    ip,
    userAgent: ua,
    cookies: { get: (n) => jar.get(n), set: (n, v) => void jar.set(n, v), delete: (n) => void jar.delete(n) },
  };
}

async function call<K extends keyof Reg>(name: K, input: unknown, ctx: Ctx) {
  const p = registry[name];
  const parsed = p.input.parse(input);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await (p.handler as any)(parsed, ctx)) as Awaited<ReturnType<Reg[K]["handler"]>>;
}

beforeAll(async () => {
  db = await getDb();
  const [a] = await db.select().from(s.accounts).where(eq(s.accounts.username, "admin"));
  admin = { id: a.id, username: a.username, displayName: a.displayName, role: "admin", mustChangePassword: false, kitchenIds: [] };
});

describe("full ordering flow", () => {
  it("seeds menu, tables and settings", async () => {
    const menu = await call("admin.menu", undefined, makeCtx(admin));
    expect(menu.categories.length).toBeGreaterThan(5);
    expect(menu.kitchens.length).toBe(3);
    const t = await call("admin.tables", undefined, makeCtx(admin));
    expect(t.tables.length).toBe(10);
  });

  it("orders, cooks, splits the bill and closes the table", async () => {
    const adminCtx = makeCtx(admin);
    await call("admin.settingsSave", { ...(await call("admin.settings", undefined, adminCtx)), promptpayId: "0812345678" }, adminCtx);
    const { tables } = await call("admin.tables", undefined, adminCtx);
    const table = tables[0];

    const jar = new Map<string, string>();
    const guest = makeCtx(null, jar);
    let st = await call("customer.state", { token: table.qrToken, initial: true }, guest);
    expect(st.status).toBe("not_open");
    expect(jar.get("indy_did")).toBeTruthy();

    await expect(
      call("customer.order", { token: table.qrToken, idempotencyKey: "k-closed-0001", items: [{ menuItemId: 1, qty: 1, selections: {} }] }, guest),
    ).rejects.toThrow("โต๊ะยังไม่เปิด");

    const { sessionId } = await call("admin.openTable", { tableId: table.id }, adminCtx);
    await expect(call("admin.openTable", { tableId: table.id }, adminCtx)).rejects.toThrow("เปิดอยู่แล้ว");

    st = await call("customer.state", { token: table.qrToken }, guest);
    expect(st.status).toBe("ok");
    const items = st.menu!.categories.flatMap((c) => c.items);
    const pork = items.find((i) => i.name === "ก๋วยเตี๋ยวหมูตุ๋น")!;
    const potSet = items.find((i) => i.name === "ชุดหม้อไฟหมู")!;
    const beer = items.find((i) => i.name === "เบียร์สิงห์")!;
    const group = (gid: number) => st.menu!.groups.find((g) => g.id === gid)!;
    const [gNoodle, gSize] = pork.groupIds.map(group);
    const kaolao = gNoodle.choices.find((c) => c.name === "เกาเหลา")!;
    const special = gSize.choices.find((c) => c.name === "พิเศษ")!;
    const gPot = group(potSet.groupIds[0]);
    const [n1, n2] = gPot.choices;

    const order = {
      token: table.qrToken,
      idempotencyKey: "k-order-0001",
      items: [
        { menuItemId: pork.id, qty: 2, note: "ไม่ใส่ผัก", selections: { [gNoodle.id]: { [kaolao.id]: 1 }, [gSize.id]: { [special.id]: 1 } } },
        { menuItemId: potSet.id, qty: 1, selections: { [gPot.id]: { [n1.id]: 2, [n2.id]: 2 } } },
        { menuItemId: beer.id, qty: 1, selections: {} },
      ],
    };
    const r1 = await call("customer.order", order, guest);
    const r2 = await call("customer.order", order, guest);
    expect(r2.orderId).toBe(r1.orderId);

    st = await call("customer.state", { token: table.qrToken }, guest);
    expect(st.items).toHaveLength(3);
    const porkLine = st.items.find((i) => i.name === "ก๋วยเตี๋ยวหมูตุ๋น")!;
    expect(porkLine.unitPrice).toBe(7500);

    // missing required choice is rejected with a readable error
    await expect(
      call("customer.order", { token: table.qrToken, idempotencyKey: "k-bad-0001", items: [{ menuItemId: pork.id, qty: 1, selections: {} }] }, guest),
    ).rejects.toThrow("กรุณาเลือก");

    // kitchen sees tickets split per kitchen; a kitchen account only sees its own
    const board = await call("kitchen.board", undefined, adminCtx);
    expect(board.tickets.length).toBe(2);
    const counterKitchen = board.kitchens.find((k) => k.name.startsWith("เคาน์เตอร์"))!;
    const cook: Account = { id: admin.id, username: "c", displayName: "c", role: "kitchen", mustChangePassword: false, kitchenIds: [counterKitchen.id] };
    const cookBoard = await call("kitchen.board", undefined, makeCtx(cook));
    expect(cookBoard.tickets).toHaveLength(1);
    expect(cookBoard.tickets[0].items[0].name).toBe("เบียร์สิงห์");
    const noodleTicket = board.tickets.find((t) => t.kitchenId !== counterKitchen.id)!;
    await call("kitchen.setStatus", { itemIds: noodleTicket.items.map((i) => i.id), status: "cooking" }, makeCtx(cook)); // not allowed -> no-op
    let detail = await call("admin.session", { sessionId }, adminCtx);
    expect(detail.items.every((i) => i.status === "new")).toBe(true);
    await call("kitchen.setStatus", { itemIds: noodleTicket.items.map((i) => i.id), status: "done" }, adminCtx);

    detail = await call("admin.session", { sessionId }, adminCtx);
    // 2×75 + 200 + 80
    expect(detail.outstanding).toBe(43000);
    const porkItem = detail.items.find((i) => i.name === "ก๋วยเตี๋ยวหมูตุ๋น")!;
    const beerItem = detail.items.find((i) => i.name === "เบียร์สิงห์")!;
    const potItem = detail.items.find((i) => i.name === "ชุดหม้อไฟหมู")!;

    // person A pays one bowl + beer in cash
    const p1 = await call("admin.pay", { sessionId, method: "cash", lines: [{ orderItemId: porkItem.id, qty: 1 }, { orderItemId: beerItem.id, qty: 1 }], cashReceived: 20000 }, adminCtx);
    expect(p1).toMatchObject({ amount: 15500, change: 4500, closed: false, remaining: 27500 });
    await expect(call("admin.pay", { sessionId, method: "cash", lines: [{ orderItemId: beerItem.id, qty: 1 }], cashReceived: 10000 }, adminCtx)).rejects.toThrow("ชำระไปแล้ว");
    await expect(call("admin.cancelItem", { orderItemId: beerItem.id, reason: "x" }, adminCtx)).rejects.toThrow("ชำระแล้ว");

    // person B pays the rest by transfer
    const slip = "0044" + "0006000001" + "0103004" + "0223014241113000000123ABCDE" + "5102TH" + "91049A3F";
    await expect(
      call("admin.pay", { sessionId, method: "transfer", lines: [{ orderItemId: porkItem.id, qty: 1 }, { orderItemId: potItem.id, qty: 1 }], slipUrl: "/uploads/x.webp" }, adminCtx),
    ).rejects.toThrow("ยืนยันเอง");
    const p2 = await call(
      "admin.pay",
      { sessionId, method: "transfer", lines: [{ orderItemId: porkItem.id, qty: 1 }, { orderItemId: potItem.id, qty: 1 }], slipUrl: "/uploads/x.webp", slipPayload: slip },
      adminCtx,
    );
    expect(p2).toMatchObject({ amount: 27500, closed: true, remaining: 0 });

    st = await call("customer.state", { token: table.qrToken }, guest);
    expect(st.status).toBe("not_open");

    // the same slip cannot be used on another table
    const t2 = tables[1];
    const { sessionId: s2 } = await call("admin.openTable", { tableId: t2.id }, adminCtx);
    const guest2 = makeCtx(null, new Map(), "10.0.0.2", "other-agent");
    await call("customer.state", { token: t2.qrToken, initial: true }, guest2);
    await call("customer.order", { token: t2.qrToken, idempotencyKey: "k-order-0002", items: [{ menuItemId: beer.id, qty: 1, selections: {} }] }, guest2);
    const d2 = await call("admin.session", { sessionId: s2 }, adminCtx);
    await expect(
      call("admin.pay", { sessionId: s2, method: "transfer", lines: [{ orderItemId: d2.items[0].id, qty: 1 }], slipUrl: "/u.webp", slipPayload: slip }, adminCtx),
    ).rejects.toThrow("สลิปนี้เคยใช้แล้ว");

    // voiding a payment of a closed bill reopens it (table is free)
    await call("admin.voidPayment", { paymentId: p2.paymentId, reason: "บันทึกผิด" }, adminCtx);
    detail = await call("admin.session", { sessionId }, adminCtx);
    expect(detail.session.status).toBe("open");
    expect(detail.outstanding).toBe(27500);
  });

  it("blocks a device and alerts the admin when it scans again", async () => {
    const adminCtx = makeCtx(admin);
    const { tables } = await call("admin.tables", undefined, adminCtx);
    const table = tables[2];
    const { sessionId } = await call("admin.openTable", { tableId: table.id }, adminCtx);

    const jar = new Map<string, string>();
    const troll = makeCtx(null, jar, "10.9.9.9", "troll-agent");
    await call("customer.state", { token: table.qrToken, initial: true }, troll);
    const deviceId = jar.get("indy_did")!;
    await call("admin.blockDevice", { deviceId, reason: "สั่งมั่ว", note: "สั่งเบียร์ 10 ขวด", tableId: table.id }, adminCtx);

    const st = await call("customer.state", { token: table.qrToken, initial: true }, troll);
    expect(st.status).toBe("blocked");
    await expect(
      call("customer.order", { token: table.qrToken, idempotencyKey: "k-troll-001", items: [{ menuItemId: 1, qty: 1, selections: {} }] }, troll),
    ).rejects.toThrow("ไม่สามารถสั่งอาหารได้");

    // same IP + UA but cleared cookies -> "possible match" alert, not blocked
    const cleared = makeCtx(null, new Map(), "10.9.9.9", "troll-agent");
    const st2 = await call("customer.state", { token: table.qrToken, initial: true }, cleared);
    expect(st2.status).toBe("ok");

    const ov = await call("admin.overview", undefined, adminCtx);
    expect(ov.alerts.map((a) => a.kind).sort()).toEqual(["blocked", "possible_match"]);
    expect(ov.alerts[0].reason).toBe("สั่งมั่ว");

    const blocks = await call("admin.blocks", undefined, adminCtx);
    await call("admin.unblock", { blockId: blocks.blocks[0].id }, adminCtx);
    expect((await call("customer.state", { token: table.qrToken }, troll)).status).toBe("ok");
    await call("admin.closeSession", { sessionId }, adminCtx);
  });

  it("regenerating a fixed QR invalidates the old one; per-session mode issues a new QR per opening", async () => {
    const adminCtx = makeCtx(admin);
    const { tables } = await call("admin.tables", undefined, adminCtx);
    const t = tables[3];
    await call("admin.tableRegenerate", { id: t.id }, adminCtx);
    expect((await call("customer.state", { token: t.qrToken }, makeCtx(null))).status).toBe("invalid");

    const settings = await call("admin.settings", undefined, adminCtx);
    await call("admin.settingsSave", { ...settings, qrMode: "per_session" }, adminCtx);
    const { sessionId } = await call("admin.openTable", { tableId: t.id }, adminCtx);
    const d = await call("admin.session", { sessionId }, adminCtx);
    const tok = d.session.qrToken!;
    expect((await call("customer.state", { token: tok }, makeCtx(null))).status).toBe("ok");
    await call("admin.closeSession", { sessionId }, adminCtx);
    expect((await call("customer.state", { token: tok }, makeCtx(null))).status).toBe("expired");
    await call("admin.settingsSave", { ...settings, qrMode: "fixed" }, adminCtx);
  });

  it("reports sales by day", async () => {
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const r = await call("admin.report", { from: today, to: today }, makeCtx(admin));
    expect(r.totals.cash).toBe(15500);
    expect(r.totals.transfer).toBe(0); // the transfer was voided
    expect(r.voided).toHaveLength(1);
    expect(r.top[0].name).toBeTruthy();
  });
});
