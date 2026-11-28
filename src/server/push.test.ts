import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.PGLITE_DIR = "memory://";
process.env.SEED_ADMIN_PASSWORD = "test-pass-123";
process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "BPmCYbyasun4ZERmDgy9A9NxgAjvI12n3htCRO8-HMPeLRFaLl81-VQwS4ANUpruHplkYq0euuwccAOHW-pur0A";
process.env.VAPID_PRIVATE_KEY = "AWUXmTOlMCzOhlB77wYrk3Ajz5BlbiJqd2san20p4b8";

const sent: { endpoint: string; payload: { title: string; body: string; url: string } }[] = [];
vi.mock("web-push", () => ({
  setVapidDetails: () => {},
  sendNotification: async (sub: { endpoint: string }, body: string) => {
    if (sub.endpoint.includes("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 });
    sent.push({ endpoint: sub.endpoint, payload: JSON.parse(body) });
    return {};
  },
}));

import { eq } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import * as s from "@/db/schema";
import type { Account, Ctx } from "./core";
import { registry } from "./registry";

type Reg = typeof registry;
let db: DB;
const ctx = (account: Account | null, jar = new Map<string, string>()): Ctx => ({
  db,
  account,
  ip: "10.1.1.1",
  userAgent: "push-test",
  cookies: { get: (n) => jar.get(n), set: (n, v) => void jar.set(n, v), delete: (n) => void jar.delete(n) },
});
async function call<K extends keyof Reg>(name: K, input: unknown, c: Ctx) {
  const p = registry[name];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await (p.handler as any)(p.input.parse(input), c)) as Awaited<ReturnType<Reg[K]["handler"]>>;
}
const flush = () => new Promise((r) => setTimeout(r, 300));

let admin: Account;
let cookNoodle: Account;
let cookCounter: Account;

beforeAll(async () => {
  db = await getDb();
  const [a] = await db.select().from(s.accounts).where(eq(s.accounts.username, "admin"));
  admin = { id: a.id, username: "admin", displayName: a.displayName, role: "admin", mustChangePassword: false, kitchenIds: [] };
  const kitchens = await db.select().from(s.kitchens);
  const noodle = kitchens.find((k) => k.name.includes("ก๋วยเตี๋ยว"))!;
  const counter = kitchens.find((k) => k.name.includes("เคาน์เตอร์"))!;
  const mk = async (username: string, kitchenId: number): Promise<Account> => {
    const r = await call("admin.accountSave", { username, displayName: username, role: "kitchen", kitchenIds: [kitchenId], password: "secret-123" }, ctx(admin));
    return { id: r.id, username, displayName: username, role: "kitchen", mustChangePassword: false, kitchenIds: [kitchenId] };
  };
  cookNoodle = await mk("cook-noodle", noodle.id);
  cookCounter = await mk("cook-counter", counter.id);
  const keys = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };
  await call("push.subscribe", { endpoint: "https://push.example/admin", keys }, ctx(admin));
  await call("push.subscribe", { endpoint: "https://push.example/noodle", keys }, ctx(cookNoodle));
  await call("push.subscribe", { endpoint: "https://push.example/counter", keys }, ctx(cookCounter));
  await call("push.subscribe", { endpoint: "https://push.example/gone", keys }, ctx(cookCounter));
});

describe("push notifications", () => {
  it("sends each kitchen only its own dishes, and the owner the whole order", async () => {
    const { tables } = await call("admin.tables", undefined, ctx(admin));
    const t = tables[0];
    await call("admin.openTable", { tableId: t.id }, ctx(admin));
    const guest = ctx(null);
    const st = await call("customer.state", { token: t.qrToken, initial: true }, guest);
    const items = st.menu!.categories.flatMap((c) => c.items);
    const beer = items.find((i) => i.name === "เบียร์สิงห์")!;
    const pot = items.find((i) => i.name === "หม้อไฟหมู")!;
    sent.length = 0;
    await call(
      "customer.order",
      {
        token: t.qrToken,
        idempotencyKey: "push-order-1",
        items: [
          { menuItemId: beer.id, qty: 2, selections: {} },
          { menuItemId: pot.id, qty: 1, selections: {} },
        ],
      },
      guest,
    );
    await flush();

    const by = (ep: string) => sent.filter((x) => x.endpoint.endsWith(ep)).map((x) => x.payload);
    expect(by("/noodle")).toHaveLength(1);
    expect(by("/noodle")[0].body).toBe("หม้อไฟหมู ×1");
    expect(by("/noodle")[0].url).toBe("/kitchen");
    expect(by("/counter")).toHaveLength(1);
    expect(by("/counter")[0].body).toBe("เบียร์สิงห์ ×2");
    expect(by("/admin")).toHaveLength(1);
    expect(by("/admin")[0].body).toContain("เบียร์สิงห์ ×2");
    expect(by("/admin")[0].url).toMatch(/^\/admin\/s\/\d+$/);

    // a dead subscription (410) is cleaned up
    const left = await db.select().from(s.pushSubscriptions).where(eq(s.pushSubscriptions.endpoint, "https://push.example/gone"));
    expect(left).toHaveLength(0);
  });

  it("respects per-device preferences and alerts the owner about blocked devices", async () => {
    await call("push.update", { endpoint: "https://push.example/admin", notifyOrders: false, notifyAlerts: true }, ctx(admin));
    const { tables } = await call("admin.tables", undefined, ctx(admin));
    const t = tables[1];
    await call("admin.openTable", { tableId: t.id }, ctx(admin));
    const jar = new Map<string, string>();
    const troll = ctx(null, jar);
    await call("customer.state", { token: t.qrToken, initial: true }, troll);
    await call("admin.blockDevice", { deviceId: jar.get("indy_did")!, reason: "สั่งมั่ว", tableId: t.id }, ctx(admin));
    sent.length = 0;
    await call("customer.state", { token: t.qrToken, initial: true }, troll);
    await flush();
    const toAdmin = sent.filter((x) => x.endpoint.endsWith("/admin"));
    expect(toAdmin).toHaveLength(1);
    expect(toAdmin[0].payload.title).toContain("เครื่องที่ถูกบล็อกสแกน");
    expect(toAdmin[0].payload.body).toContain("สั่งมั่ว");
    expect(sent.filter((x) => !x.endpoint.endsWith("/admin"))).toHaveLength(0);
  });
});
