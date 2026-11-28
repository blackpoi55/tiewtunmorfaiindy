import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { menuArtUrl } from "./menu-art-map";
import * as s from "./schema";

type AnyDb = PgliteDatabase<typeof s>;

const B = (baht: number) => Math.round(baht * 100);

const NOODLES = ["เส้นเล็ก", "เส้นหมี่ขาว", "บะหมี่", "วุ้นเส้น", "เส้นใหญ่", "มาม่า"];
const POT_NOODLES = ["เส้นเล็ก", "เส้นใหญ่", "หมี่หยก", "หมี่เหลือง", "วุ้นเส้น", "หมี่ขาว", "มาม่า"];

type GroupKey = "noodle" | "size" | "egg" | "potNoodles" | "blanchNoodle";
type SeedItem = { name: string; price: number; groups?: GroupKey[]; kitchen: "noodle" | "yum" | "counter"; desc?: string };
type SeedCategory = { name: string; subtitle?: string; items: SeedItem[] };

const MENU: SeedCategory[] = [
  {
    name: "ก๋วยเตี๋ยวหมู",
    subtitle: "หมูตุ๋น · ตับ · หมูนุ่ม · ลูกชิ้น",
    items: [{ name: "ก๋วยเตี๋ยวหมูตุ๋น", price: 60, groups: ["noodle", "size"], kitchen: "noodle" }],
  },
  {
    name: "ก๋วยเตี๋ยวเนื้อ",
    subtitle: "เนื้อตุ๋น · เอ็น · เนื้อสด · สไบนาง · ลูกชิ้น",
    items: [{ name: "ก๋วยเตี๋ยวเนื้อตุ๋น", price: 70, groups: ["noodle", "size"], kitchen: "noodle" }],
  },
  {
    name: "หม้อไฟ",
    subtitle: "ไม่รวมเส้น",
    items: [
      { name: "หม้อไฟหมู", price: 180, kitchen: "noodle" },
      { name: "หม้อไฟเนื้อ", price: 200, kitchen: "noodle" },
      { name: "หม้อไฟหมู + เนื้อ", price: 220, kitchen: "noodle" },
    ],
  },
  {
    name: "ชุดหม้อไฟ",
    subtitle: "รวมเส้น 4 ที่ เลือกเส้นได้",
    items: [
      { name: "ชุดหม้อไฟหมู", price: 200, groups: ["potNoodles"], kitchen: "noodle" },
      { name: "ชุดหม้อไฟเนื้อ", price: 230, groups: ["potNoodles"], kitchen: "noodle" },
      { name: "ชุดหม้อไฟหมู + เนื้อ", price: 250, groups: ["potNoodles"], kitchen: "noodle" },
    ],
  },
  {
    name: "ลวกจิ้ม",
    items: [
      { name: "เนื้อตุ๋นลวกจิ้ม", price: 80, kitchen: "noodle" },
      { name: "เนื้อรวมลวกจิ้ม", price: 80, kitchen: "noodle" },
      { name: "เนื้อสดใบพายสไลด์ลวกจิ้ม", price: 80, kitchen: "noodle" },
      { name: "สไบนางลวกจิ้ม", price: 70, kitchen: "noodle" },
      { name: "หมูตุ๋นลวกจิ้ม", price: 70, kitchen: "noodle" },
      { name: "หมูรวมลวกจิ้ม", price: 70, kitchen: "noodle" },
      { name: "หมูนุ่มลวกจิ้ม", price: 70, kitchen: "noodle" },
      { name: "ตับหมูลวกจิ้ม", price: 60, kitchen: "noodle" },
      { name: "ลูกชิ้นหมูลวกจิ้ม", price: 60, kitchen: "noodle" },
      { name: "ลูกชิ้นเนื้อลวกจิ้ม", price: 60, kitchen: "noodle" },
      { name: "หมูสามชั้นลวกจิ้ม", price: 60, kitchen: "noodle" },
    ],
  },
  {
    name: "เมนูข้าว",
    subtitle: "พิเศษ +10",
    items: [
      { name: "ข้าวหน้าหมูตุ๋น", price: 60, groups: ["size", "egg"], kitchen: "yum" },
      { name: "ข้าวหน้าหมูรวม", price: 60, groups: ["size", "egg"], kitchen: "yum" },
      { name: "ข้าวหน้าเนื้อตุ๋น", price: 70, groups: ["size", "egg"], kitchen: "yum" },
      { name: "ข้าวหน้าเนื้อรวม", price: 70, groups: ["size", "egg"], kitchen: "yum" },
      { name: "ข้าวกะเพราหมูตุ๋น", price: 75, groups: ["size", "egg"], kitchen: "yum" },
      { name: "ข้าวกะเพราเนื้อตุ๋น", price: 80, groups: ["size", "egg"], kitchen: "yum" },
      { name: "บะหมี่กะเพราหมูตุ๋น", price: 75, groups: ["size", "egg"], kitchen: "yum" },
      { name: "บะหมี่กะเพราเนื้อตุ๋น", price: 80, groups: ["size", "egg"], kitchen: "yum" },
    ],
  },
  {
    name: "ยำ",
    items: [
      { name: "ยำเนื้อตุ๋น", price: 95, kitchen: "yum" },
      { name: "ยำเนื้อรวม", price: 95, kitchen: "yum" },
      { name: "ยำเนื้อสดใบพายสไลด์", price: 95, kitchen: "yum" },
      { name: "ยำสไบนาง", price: 85, kitchen: "yum" },
      { name: "ยำหมูตุ๋น", price: 85, kitchen: "yum" },
      { name: "ยำหมูรวม", price: 85, kitchen: "yum" },
      { name: "ยำหมูนุ่ม", price: 85, kitchen: "yum" },
      { name: "ยำหมูสามชั้นสไลด์", price: 85, kitchen: "yum" },
      { name: "ยำตับหมู", price: 85, kitchen: "yum" },
      { name: "ยำลูกชิ้นหมู", price: 75, kitchen: "yum" },
      { name: "ยำลูกชิ้นเนื้อ", price: 75, kitchen: "yum" },
    ],
  },
  {
    name: "เพิ่มเติม",
    items: [
      { name: "เส้นลวก", price: 10, groups: ["blanchNoodle"], kitchen: "noodle" },
      { name: "ผักลวก", price: 5, kitchen: "noodle" },
      { name: "ข้าวสวย", price: 10, kitchen: "counter" },
      { name: "แคปหมู", price: 15, kitchen: "counter" },
      { name: "น้ำจิ้มเพิ่ม", price: 5, kitchen: "counter", desc: "ต่อถุง" },
      { name: "น้ำแข็ง", price: 2, kitchen: "counter", desc: "ต่อแก้ว" },
    ],
  },
  {
    name: "เครื่องดื่ม",
    items: [
      { name: "น้ำลำไย", price: 25, kitchen: "counter" },
      { name: "กระเจี๊ยบ", price: 25, kitchen: "counter" },
      { name: "โอเลี้ยง", price: 25, kitchen: "counter" },
      { name: "ชาดำเย็น", price: 25, kitchen: "counter" },
      { name: "ชาเย็น", price: 30, kitchen: "counter" },
      { name: "ชามะนาว", price: 30, kitchen: "counter" },
      { name: "น้ำอัดลม", price: 15, kitchen: "counter" },
      { name: "น้ำเปล่า", price: 10, kitchen: "counter" },
      { name: "เบียร์ช้าง", price: 75, kitchen: "counter" },
      { name: "เบียร์ลีโอ", price: 75, kitchen: "counter" },
      { name: "เบียร์สิงห์", price: 80, kitchen: "counter" },
    ],
  },
];

export async function ensureSeeded(db: AnyDb) {
  const existing = await db.select({ id: s.settings.id }).from(s.settings).limit(1);
  if (existing.length) return;

  await db.transaction(async (tx) => {
    await tx.insert(s.settings).values({ id: 1 });

    const [kNoodle, kYum, kCounter] = await tx
      .insert(s.kitchens)
      .values([
        { name: "ครัวก๋วยเตี๋ยว · หม้อไฟ", sort: 1 },
        { name: "ครัวยำ · ข้าว", sort: 2 },
        { name: "เคาน์เตอร์ · เครื่องดื่ม", sort: 3 },
      ])
      .returning();
    const kitchenOf = { noodle: kNoodle.id, yum: kYum.id, counter: kCounter.id };

    const groupDefs: Record<GroupKey, { name: string; min: number; max: number; repeat: boolean; choices: [string, number][] }> = {
      noodle: { name: "เลือกเส้น", min: 1, max: 1, repeat: false, choices: [...NOODLES.map((n) => [n, 0] as [string, number]), ["เกาเหลา", 5]] },
      size: { name: "ขนาด", min: 1, max: 1, repeat: false, choices: [["ธรรมดา", 0], ["พิเศษ", 10]] },
      egg: { name: "ไข่ดาว", min: 0, max: 1, repeat: false, choices: [["ไข่ดาว", 10]] },
      potNoodles: { name: "เลือกเส้น 4 ที่", min: 4, max: 4, repeat: true, choices: [...POT_NOODLES, "ข้าว"].map((n) => [n, 0]) },
      blanchNoodle: { name: "เลือกเส้นลวก", min: 1, max: 1, repeat: false, choices: POT_NOODLES.map((n) => [n, 0]) },
    };
    const groupIds = {} as Record<GroupKey, number>;
    for (const [key, g] of Object.entries(groupDefs) as [GroupKey, (typeof groupDefs)[GroupKey]][]) {
      const [row] = await tx
        .insert(s.optionGroups)
        .values({ name: g.name, minSelect: g.min, maxSelect: g.max, allowRepeat: g.repeat })
        .returning();
      groupIds[key] = row.id;
      await tx.insert(s.optionChoices).values(g.choices.map(([name, delta], i) => ({ groupId: row.id, name, priceDelta: B(delta), sort: i })));
    }

    let catSort = 0;
    for (const cat of MENU) {
      const [c] = await tx.insert(s.categories).values({ name: cat.name, subtitle: cat.subtitle ?? "", sort: ++catSort }).returning();
      let itemSort = 0;
      for (const it of cat.items) {
        const [m] = await tx
          .insert(s.menuItems)
          .values({ categoryId: c.id, kitchenId: kitchenOf[it.kitchen], name: it.name, description: it.desc ?? "", basePrice: B(it.price), imageUrl: menuArtUrl(it.name), sort: ++itemSort })
          .returning();
        if (it.groups?.length) {
          await tx.insert(s.menuItemOptionGroups).values(it.groups.map((gk, i) => ({ menuItemId: m.id, groupId: groupIds[gk], sort: i })));
        }
      }
    }

    await tx.insert(s.diningTables).values(
      Array.from({ length: 10 }, (_, i) => ({ name: `โต๊ะ ${i + 1}`, sort: i + 1, qrToken: randomBytes(16).toString("base64url") })),
    );

    const password = process.env.SEED_ADMIN_PASSWORD || randomBytes(6).toString("base64url");
    await tx.insert(s.accounts).values({
      username: "admin",
      displayName: "เจ้าของร้าน",
      role: "admin",
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: !process.env.SEED_ADMIN_PASSWORD,
    });
    if (!process.env.SEED_ADMIN_PASSWORD) {
      const msg = `Initial admin login -> username: admin  password: ${password}  (you will be asked to change it)`;
      console.log(`\n[seed] ${msg}\n`);
      try {
        const dir = path.join(process.cwd(), ".data");
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "initial-admin.txt"), msg + "\n");
      } catch {
        /* read-only filesystem (serverless) – the console log is enough */
      }
    }
  });
}
