"use client";
import {
  ArrowRight,
  Ban,
  BellPlus,
  BellRing,
  Camera,
  ChartColumn,
  Check,
  ChefHat,
  CircleHelp,
  CookingPot,
  HandCoins,
  ImagePlus,
  LayoutGrid,
  PackageX,
  QrCode,
  Rocket,
  ShieldBan,
  Shuffle,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DishArt, TableArt } from "@/components/brand";
import { cn } from "@/components/ui";
import { useLive } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

/* ------------------------------------------------------------------ */
/* small visual helpers that look like the real buttons               */
/* ------------------------------------------------------------------ */
const Btn = ({ children, gold }: { children: ReactNode; gold?: boolean }) => (
  <span className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap", gold ? "bg-brass text-ink-950" : "border border-line-strong text-cream")}>
    {children}
  </span>
);
const Dot = ({ c, label }: { c: string; label: string }) => (
  <span className="flex items-center gap-2 text-sm text-cream-2">
    <span className="size-3 rounded-full" style={{ background: c }} />
    {label}
  </span>
);
const Arrow = () => <ArrowRight className="size-4 shrink-0 text-brass-lo" />;

type Section = {
  id: string;
  icon: LucideIcon;
  color: string;
  title: string;
  steps: ReactNode[];
  visual?: ReactNode;
  tip?: ReactNode;
  link?: { href: string; label: string };
};

const SECTIONS: Section[] = [
  {
    id: "open",
    icon: LayoutGrid,
    color: "#6aa7d8",
    title: "เปิดโต๊ะ ให้ลูกค้าสั่ง",
    steps: [
      <>
        ไปที่ <b>หน้าร้าน</b>
      </>,
      <>
        แตะโต๊ะ<b>ว่าง</b> → กด <b>เปิดโต๊ะ</b>
      </>,
      <>ลูกค้าสแกน QR ที่โต๊ะ แล้วสั่งได้เลย</>,
    ],
    visual: (
      <div className="flex items-center justify-center gap-3">
        <TableArt className="h-14 w-auto" />
        <Arrow />
        <Btn gold>เปิดโต๊ะ</Btn>
        <Arrow />
        <TableArt color="#6aa7d8" busy className="h-14 w-auto" />
      </div>
    ),
    tip: "โต๊ะที่ยังไม่เปิด ลูกค้าดูเมนูได้ แต่สั่งไม่ได้ (กันคนถ่ายรูป QR ไปสั่งเล่น)",
    link: { href: "/admin", label: "หน้าร้าน" },
  },
  {
    id: "colors",
    icon: CircleHelp,
    color: "#e4c48d",
    title: "สีของโต๊ะ บอกอะไร",
    steps: [<>ดูสีขอบโต๊ะในหน้าร้าน รู้สถานะทันทีไม่ต้องกดเข้าไป</>],
    visual: (
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-3 2xl:grid-cols-2">
        <Dot c="#5a4f43" label="ว่าง" />
        <Dot c="#6aa7d8" label="นั่งแล้ว ยังไม่สั่ง" />
        <Dot c="#e4c48d" label="ออเดอร์ใหม่ (กระพริบ)" />
        <Dot c="#e0a247" label="ครัวกำลังทำ" />
        <Dot c="#74b08c" label="เสิร์ฟครบ รอเช็คบิล" />
        <Dot c="#d4573f" label="นั่งนานไม่สั่ง" />
      </div>
    ),
  },
  {
    id: "kitchen",
    icon: ChefHat,
    color: "#e0a247",
    title: "จอครัว",
    steps: [
      <>
        ครัวล็อกอินด้วยบัญชีของครัว → เปิด <b>จอครัว</b>
      </>,
      <>
        กด <b>เริ่มรับออเดอร์</b> 1 ครั้ง (เปิดเสียงเตือน)
      </>,
      <>
        ออเดอร์เด้งเอง → กด <b>รับ</b> → ทำเสร็จกด <b>เสร็จทั้งใบ</b>
      </>,
    ],
    visual: (
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full bg-brass/20 px-2.5 py-1 text-xs text-brass-hi">
          <BellRing className="size-3.5" /> ใบใหม่
        </span>
        <Arrow />
        <Btn>
          <ChefHat className="size-3.5" /> รับ
        </Btn>
        <Arrow />
        <Btn gold>
          <Check className="size-3.5" /> เสร็จทั้งใบ
        </Btn>
      </div>
    ),
    tip: "แตะทีละจานเพื่อติ๊กว่าเสร็จได้ · ใบที่รอนานเกินเวลาจะเป็นสีแดง · กดพลาดย้อนได้ที่แท็บ \"เสร็จแล้ว\"",
    link: { href: "/kitchen", label: "จอครัว" },
  },
  {
    id: "soldout",
    icon: PackageX,
    color: "#d4573f",
    title: "ของหมด",
    steps: [
      <>
        จอครัว → กดปุ่ม <PackageX className="inline size-4 text-brass" /> มุมขวาบน
      </>,
      <>
        ปิดสวิตช์เมนูที่หมด หรือแตะตัวเลือกที่หมด (เช่น <b>หมี่หยก</b>)
      </>,
      <>ลูกค้าจะเห็นเป็นสีเทา สั่งไม่ได้ทันที</>,
    ],
    tip: "แอดมินทำได้ที่หน้า เมนู ด้วยสวิตช์ \"มี/หมด\" ข้างแต่ละเมนู",
  },
  {
    id: "bill",
    icon: Wallet,
    color: "#74b08c",
    title: "เช็คบิล",
    steps: [
      <>
        หน้าร้าน → แตะโต๊ะ → กล่อง <b>เช็คบิล</b> ด้านขวา
      </>,
      <>ติ๊กรายการที่จะจ่าย (ระบบเลือกทั้งหมดไว้ให้)</>,
      <>
        เลือก <b>เงินสด</b> หรือ <b>โอน</b> → กดยืนยัน
      </>,
    ],
    visual: (
      <div className="flex justify-center">
        <span className="inline-flex rounded-2xl border border-line bg-ink-900 p-1 text-xs">
          <span className="rounded-xl bg-ink-700 px-4 py-1.5 text-cream">เงินสด</span>
          <span className="px-4 py-1.5 text-muted">โอน</span>
        </span>
      </div>
    ),
    tip: "จ่ายครบทุกรายการ โต๊ะจะปิดเอง แล้ว QR โต๊ะนั้นสั่งไม่ได้จนกว่าจะเปิดใหม่",
  },
  {
    id: "cash",
    icon: HandCoins,
    color: "#b8862c",
    title: "รับเงินสด",
    steps: [
      <>
        กดยอดที่ลูกค้าให้ เช่น <b>฿500</b> หรือพิมพ์เอง
      </>,
      <>ระบบคิดเงินทอนให้ (ตัวเขียว)</>,
      <>
        กด <b>รับเงินสด</b>
      </>,
    ],
    visual: (
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Btn>พอดี</Btn>
        <Btn>฿500</Btn>
        <Btn>฿1,000</Btn>
        <span className="rounded-xl bg-jade/15 px-3 py-1.5 text-xs text-jade">ทอน ฿45</span>
      </div>
    ),
  },
  {
    id: "transfer",
    icon: QrCode,
    color: "#3a8bd6",
    title: "รับโอน + สลิป",
    steps: [
      <>
        กด <b>แสดง QR พร้อมเพย์</b> ให้ลูกค้าสแกน (ยอดใส่ให้แล้ว)
      </>,
      <>
        ลูกค้าโอนเสร็จ → กด <b>ถ่ายรูปสลิป</b>
      </>,
      <>
        เห็น <span className="text-jade">✓ ตรวจซ้ำแล้ว</span> → กด <b>ยืนยันรับโอน</b>
      </>,
    ],
    visual: (
      <div className="flex items-center justify-center gap-3">
        <QrCode className="size-10 text-[#3a8bd6]" strokeWidth={1.4} />
        <Arrow />
        <Camera className="size-10 text-brass" strokeWidth={1.4} />
        <Arrow />
        <span className="rounded-xl bg-jade/15 px-3 py-1.5 text-xs text-jade">✓ ตรวจซ้ำแล้ว</span>
      </div>
    ),
    tip: "สลิปเก่าที่เคยใช้แล้ว ระบบจะไม่รับ · ถ้าอ่าน QR บนสลิปไม่ได้ ให้เช็คยอดในแอปธนาคารแล้วติ๊กยืนยันเอง",
  },
  {
    id: "split",
    icon: Users,
    color: "#e4c48d",
    title: "แยกจ่าย",
    steps: [
      <>ติ๊กเฉพาะรายการของคนแรก (สั่ง 2 ชาม กด − ให้เหลือ 1 ได้)</>,
      <>รับเงินคนแรก</>,
      <>รายการที่เหลือจะถูกเลือกไว้ให้คนต่อไปเอง</>,
    ],
  },
  {
    id: "fix",
    icon: Ban,
    color: "#d4573f",
    title: "ยกเลิก / แก้พลาด",
    steps: [
      <>
        <b>ยกเลิกอาหาร</b>: หน้าโต๊ะ → กด ✕ ที่รายการ → ใส่เหตุผล
      </>,
      <>
        <b>รับเงินผิด</b>: กล่อง &ldquo;การชำระ&rdquo; → กด ↶ → ใส่เหตุผล
      </>,
    ],
    tip: "อาหารที่จ่ายแล้วยกเลิกไม่ได้ ต้องยกเลิกการชำระก่อน · ทุกการยกเลิกบันทึกไว้ในประวัติการทำงาน",
  },
  {
    id: "move",
    icon: Shuffle,
    color: "#6aa7d8",
    title: "ย้ายโต๊ะ · ต่อเวลา · ปิดโต๊ะ",
    steps: [
      <>
        <b>ย้ายโต๊ะ</b>: หน้าโต๊ะ → ปุ่ม ย้ายโต๊ะ → เลือกโต๊ะว่าง
      </>,
      <>
        <b>ต่อเวลา</b>: โต๊ะสีแดง (นั่งนาน) → ปุ่ม ต่อเวลา ให้สั่งต่อได้
      </>,
      <>
        <b>ปิดโต๊ะ</b>: ไม่มียอดค้าง → ปุ่ม ปิดโต๊ะ
      </>,
    ],
    tip: "ย้ายโต๊ะแล้ว ให้ลูกค้าสแกน QR ของโต๊ะใหม่",
  },
  {
    id: "block",
    icon: ShieldBan,
    color: "#d4573f",
    title: "บล็อกคนสั่งมั่ว",
    steps: [
      <>หน้าโต๊ะ → ที่หัวออเดอร์ที่แปลก กด บล็อกเครื่อง</>,
      <>ใส่เหตุผล (และบันทึกถ้ามี) → บล็อก</>,
      <>เครื่องนั้นสั่งไม่ได้อีก ถ้ากลับมาสแกน หน้าร้านจะเด้งเตือนสีแดง</>,
    ],
    visual: (
      <div className="flex justify-center">
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-[#f08a73] ring-1 ring-chili/40">
          <ShieldBan className="size-3.5" /> บล็อกเครื่อง
        </span>
      </div>
    ),
    tip: "ปลดบล็อกได้ที่ เครื่องที่บล็อก",
    link: { href: "/admin/blocks", label: "เครื่องที่บล็อก" },
  },
  {
    id: "menu",
    icon: ImagePlus,
    color: "#e4c48d",
    title: "แก้เมนู · ใส่รูป",
    steps: [
      <>
        <b>เมนู</b> → แตะเมนู → แตะรูป → ถ่ายหรือเลือกรูป
      </>,
      <>แก้ชื่อ ราคา หมวด ครัวที่ทำ → บันทึก</>,
      <>
        ตัวเลือก (เส้น ขนาด ฯลฯ) แก้ที่แท็บ <b>ตัวเลือก</b>
      </>,
    ],
    visual: (
      <div className="flex items-center justify-center gap-3">
        <DishArt src="/menu-art/pork-noodle.svg" name="" category="" className="size-14" rounded="rounded-2xl" />
        <Arrow />
        <Camera className="size-8 text-brass" strokeWidth={1.4} />
      </div>
    ),
    link: { href: "/admin/menu", label: "เมนู" },
  },
  {
    id: "report",
    icon: ChartColumn,
    color: "#3a8bd6",
    title: "ดูยอดขาย · สลิปย้อนหลัง",
    steps: [
      <>
        <b>รายงาน</b> → เลือกวันนี้ / 7 วัน / เดือนนี้
      </>,
      <>ดูยอดรวม เงินสด โอน และเมนูขายดี</>,
      <>
        แท็บ <b>สลิป</b> → แตะสลิปเพื่อดูว่าจ่ายค่าอะไร
      </>,
    ],
    link: { href: "/admin/reports", label: "รายงาน" },
  },
];

SECTIONS.push({
  id: "install",
  icon: BellPlus,
  color: "#74b08c",
  title: "ติดตั้งแอป · เปิดแจ้งเตือน",
  steps: [
    <>
      เปิด <b>ติดตั้งแอป & แจ้งเตือน</b> บนเครื่องที่จะใช้
    </>,
    <>ทำตามขั้นตอนของเครื่องนั้น (Android · iPhone · Windows · Mac)</>,
    <>
      กด <b>เปิดการแจ้งเตือน</b> → <b>ส่งแจ้งเตือนทดสอบ</b>
    </>,
  ],
  tip: "ครัวได้แจ้งเตือนเฉพาะของครัวตัวเอง · เจ้าของร้านได้ทุกออเดอร์ + เครื่องที่ถูกบล็อก · iPhone ต้องติดตั้งลงหน้าจอโฮมก่อน",
  link: { href: "/install", label: "ติดตั้งแอป" },
});

const FAQ: { q: string; a: string }[] = [
  { q: "ลูกค้าสแกนแล้วสั่งไม่ได้", a: "เช็คว่าเปิดโต๊ะแล้วหรือยัง (หน้าร้าน โต๊ะต้องไม่ใช่สีเทา)" },
  { q: "QR หาย / มีคนถ่ายรูป QR ไป", a: "โต๊ะ & QR → กด ↻ ที่โต๊ะนั้น เพื่อออก QR ใหม่ แล้วพิมพ์แปะใหม่ QR เก่าจะใช้ไม่ได้ทันที" },
  { q: "จอครัวไม่มีเสียง", a: "กด \"เริ่มรับออเดอร์\" ทุกครั้งที่เปิดจอใหม่ และเช็คว่าไอคอนลำโพงไม่ได้ขีดฆ่า" },
  { q: "พนักงานลืมรหัส", a: "บัญชีพนักงาน → แตะชื่อ → ตั้งรหัสใหม่ (เขาจะต้องเปลี่ยนเองตอนล็อกอิน)" },
  { q: "พนักงานลาออก", a: "บัญชีพนักงาน → แตะชื่อ → ปิดใช้งาน เครื่องที่ล็อกอินอยู่จะหลุดทันที" },
  { q: "อยากรู้ว่าใครยกเลิก/รับเงิน", a: "ประวัติการทำงาน มีบันทึกทุกอย่างพร้อมชื่อบัญชีและเวลา" },
];

/* ------------------------------------------------------------------ */
export default function GuidePage() {
  return (
    <div className="pb-16">
      <PageHeader title="คู่มือใช้งาน" sub="อ่านจบใน 5 นาที · แตะหัวข้อเพื่อกระโดดไป" />

      <div className="grid gap-6 px-4 sm:px-8 xl:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 xl:sticky xl:top-6 xl:mx-0 xl:flex-col xl:self-start xl:overflow-visible xl:px-0">
          {[{ id: "start", title: "เริ่มต้นครั้งแรก", icon: Rocket, color: "#c9a36a" }, ...SECTIONS, { id: "faq", title: "ปัญหาที่เจอบ่อย", icon: CircleHelp, color: "#8d8170" }].map((s) => {
            const Icon = s.icon;
            return (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="flex shrink-0 items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-sm whitespace-nowrap text-cream-2 transition hover:border-brass/40 hover:text-cream xl:rounded-xl xl:border-transparent xl:px-3 xl:py-2 xl:hover:bg-ink-900"
              >
                <Icon className="size-4" style={{ color: s.color }} strokeWidth={1.8} />
                {s.title}
              </a>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-5">
          <Checklist />
          <div className="grid gap-5 2xl:grid-cols-2">
            {SECTIONS.map((s, i) => (
              <SectionCard key={s.id} s={s} n={i + 1} />
            ))}
          </div>
          <FaqCard />
        </div>
      </div>
    </div>
  );
}

function SectionCard({ s, n }: { s: Section; n: number }) {
  const Icon = s.icon;
  return (
    <section
      id={s.id}
      className="scroll-mt-6 overflow-hidden rounded-[26px] border border-line bg-ink-900/80"
      style={{ backgroundImage: `radial-gradient(110% 70% at 100% 0%, ${s.color}1c, transparent 55%)` }}
    >
      <div className="flex items-center gap-3 px-5 pt-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${s.color}22`, color: s.color }}>
          <Icon className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] tracking-[0.2em] text-muted">ข้อ {n}</div>
          <h2 className="font-display text-xl leading-tight text-cream">{s.title}</h2>
        </div>
        {s.link ? (
          <Link href={s.link.href} className="shrink-0 rounded-full border border-line-strong px-3 py-1 text-xs text-brass transition hover:border-brass">
            ไปที่หน้านี้ →
          </Link>
        ) : null}
      </div>

      {s.visual ? <div className="mx-5 mt-4 rounded-2xl border border-line bg-ink-950/60 px-4 py-4">{s.visual}</div> : null}

      <ol className="space-y-2.5 px-5 pt-4 pb-5">
        {s.steps.map((st, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-cream">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold" style={{ background: s.color, color: "#0e0c0a" }}>
              {i + 1}
            </span>
            <span className="min-w-0 [&_b]:font-semibold [&_b]:text-brass-hi">{st}</span>
          </li>
        ))}
      </ol>

      {s.tip ? (
        <div className="mx-5 mb-5 flex gap-2 rounded-2xl bg-ink-850 px-4 py-3 text-sm text-cream-2">
          <span className="shrink-0">💡</span>
          <span>{s.tip}</span>
        </div>
      ) : null}
    </section>
  );
}

/** Setup checklist that ticks itself from the shop's real data. */
function Checklist() {
  const settings = useLive("admin.settings", undefined, { pollSec: 60 });
  const accounts = useLive("admin.accounts", undefined, { pollSec: 60 });
  const tables = useLive("admin.tables", undefined, { pollSec: 60 });
  const menu = useLive("admin.menu", undefined, { pollSec: 60 });

  const kitchens = menu.data?.kitchens.filter((k) => k.isActive) ?? [];
  const kitchenAccounts = accounts.data?.accounts.filter((a) => a.role === "kitchen" && a.isActive) ?? [];
  const covered = kitchens.filter((k) => kitchenAccounts.some((a) => a.kitchenIds.includes(k.id))).length;
  const items = menu.data?.categories.flatMap((c) => c.items) ?? [];
  const realPhotos = items.filter((i) => i.imageUrl && !i.imageUrl.startsWith("/menu-art/")).length;

  const rows: { done: boolean; title: string; detail: string; href: string; icon: LucideIcon }[] = [
    { done: !!settings.data?.promptpayId, title: "ใส่เบอร์พร้อมเพย์", detail: settings.data?.promptpayId ? "ตั้งค่าแล้ว" : "ตั้งค่าร้าน → พร้อมเพย์", href: "/admin/settings", icon: Wallet },
    { done: kitchens.length > 0 && covered === kitchens.length, title: "ทุกครัวมีบัญชี", detail: `${covered}/${kitchens.length} ครัว`, href: "/admin/accounts", icon: Users },
    { done: (tables.data?.tables.filter((t) => t.isActive).length ?? 0) > 0, title: "ตั้งจำนวนโต๊ะ แล้วพิมพ์ QR", detail: `${tables.data?.tables.filter((t) => t.isActive).length ?? 0} โต๊ะ`, href: "/admin/tables", icon: QrCode },
    { done: items.length > 0 && realPhotos === items.length, title: "ใส่รูปอาหารจริง", detail: `${realPhotos}/${items.length} เมนู (ตอนนี้ใช้ภาพวาดแทนได้)`, href: "/admin/menu", icon: ImagePlus },
    { done: false, title: "ลองสั่ง 1 รอบ", detail: "เปิดโต๊ะ → สแกน QR ด้วยมือถือ → สั่ง → เช็คบิล", href: "/admin", icon: CookingPot },
  ];
  const doneCount = rows.filter((r) => r.done).length;

  return (
    <section id="start" className="scroll-mt-6 overflow-hidden rounded-[26px] border border-brass/30 bg-gradient-to-br from-[#2a2017] via-ink-900 to-ink-900">
      <div className="relative px-5 pt-5 pb-4 sm:px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/menu-art/hotpot-set-mix.svg" alt="" className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full opacity-50" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-brass/20 text-brass-hi">
            <Rocket className="size-5" />
          </span>
          <div>
            <h2 className="font-display text-xl text-cream">เริ่มต้นครั้งแรก</h2>
            <div className="text-sm text-muted">
              เสร็จแล้ว {doneCount}/{rows.length} · ติ๊กถูกเองเมื่อทำเสร็จ
            </div>
          </div>
        </div>
        <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-ink-800">
          <div className="h-full rounded-full bg-brass transition-all" style={{ width: `${(doneCount / rows.length) * 100}%` }} />
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <li key={r.title}>
              <Link href={r.href} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-ink-850 sm:px-6">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2", r.done ? "border-jade bg-jade text-ink-950" : "border-line-strong text-muted")}>
                  {r.done ? <Check className="size-4" strokeWidth={3} /> : <Icon className="size-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("text-[15px]", r.done ? "text-cream-2" : "text-cream")}>{r.title}</div>
                  <div className="truncate text-xs text-muted">{r.detail}</div>
                </div>
                <ArrowRight className="size-4 text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FaqCard() {
  return (
    <section id="faq" className="scroll-mt-6 rounded-[26px] border border-line bg-ink-900/80 p-5 sm:p-6">
      <div className="mb-3 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-ink-800 text-cream-2">
          <CircleHelp className="size-5" />
        </span>
        <h2 className="font-display text-xl text-cream">ปัญหาที่เจอบ่อย</h2>
      </div>
      <div className="divide-y divide-line">
        {FAQ.map((f) => (
          <details key={f.q} className="group py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] text-cream">
              {f.q}
              <span className="text-brass transition group-open:rotate-45">＋</span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-cream-2">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
