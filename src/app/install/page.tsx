"use client";
import {
  AppWindow,
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  Check,
  ChefHat,
  Crown,
  Download,
  EllipsisVertical,
  Laptop,
  Monitor,
  Settings,
  Share,
  Smartphone,
  SquarePlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { useInstallPrompt, usePlatform, usePush, useStandalone, type Platform } from "@/components/pwa";
import { Button, Spinner, Switch, cn, useToast } from "@/components/ui";

type Tab = Exclude<Platform, "other">;
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "android", label: "Android", icon: Smartphone },
  { id: "ios", label: "iPhone / iPad", icon: Smartphone },
  { id: "windows", label: "คอม Windows", icon: Monitor },
  { id: "mac", label: "Mac", icon: Laptop },
];

const K = ({ children }: { children: ReactNode }) => <b className="font-semibold text-brass-hi">{children}</b>;
const Ico = ({ icon: Icon }: { icon: LucideIcon }) => (
  <span className="mx-0.5 inline-grid size-6 place-items-center rounded-md bg-ink-700 align-middle text-cream">
    <Icon className="size-3.5" />
  </span>
);

const STEPS: Record<Tab, { steps: ReactNode[]; tip: ReactNode }> = {
  android: {
    steps: [
      <>
        เปิดเว็บร้านด้วย <K>Chrome</K> แล้วล็อกอิน
      </>,
      <>
        กดปุ่ม <K>ติดตั้งเลย</K> ด้านบน หรือ <Ico icon={EllipsisVertical} /> → <K>ติดตั้งแอป</K>
      </>,
      <>
        ไอคอน <K>Indy</K> จะอยู่บนหน้าจอโฮม แตะเปิดได้เลย
      </>,
      <>
        กลับมาหน้านี้ แล้วกด <K>เปิดการแจ้งเตือน</K>
      </>,
    ],
    tip: (
      <>
        ให้แจ้งเตือนมาตรงเวลา: ตั้งค่า → แอป → Chrome → แบตเตอรี่ → <K>ไม่จำกัด</K>
      </>
    ),
  },
  ios: {
    steps: [
      <>
        เปิดเว็บร้านด้วย <K>Safari</K> (ต้องเป็น Safari เท่านั้น)
      </>,
      <>
        กดปุ่มแชร์ <Ico icon={Share} /> ที่แถบล่าง
      </>,
      <>
        เลื่อนหา <Ico icon={SquarePlus} /> <K>เพิ่มไปยังหน้าจอโฮม</K> → กด <K>เพิ่ม</K>
      </>,
      <>
        เปิดแอป <K>Indy</K> จากหน้าจอโฮม แล้วมาหน้านี้ กด <K>เปิดการแจ้งเตือน</K>
      </>,
    ],
    tip: (
      <>
        แจ้งเตือนบน iPhone ต้องเป็น <K>iOS 16.4 ขึ้นไป</K> และต้องเปิดจากไอคอนบนหน้าจอโฮม (เปิดผ่าน Safari ธรรมดาจะไม่ได้รับ)
      </>
    ),
  },
  windows: {
    steps: [
      <>
        เปิดเว็บร้านด้วย <K>Chrome</K> หรือ <K>Edge</K>
      </>,
      <>
        กดปุ่ม <K>ติดตั้งเลย</K> ด้านบน หรือไอคอน <Ico icon={AppWindow} /> ท้ายช่องที่อยู่เว็บ
      </>,
      <>
        แอปเปิดเป็นหน้าต่างของตัวเอง คลิกขวาที่ Taskbar → <K>ปักหมุด</K>
      </>,
    ],
    tip: (
      <>
        เปิดแจ้งเตือนใน Windows: Settings <Ico icon={Settings} /> → System → Notifications → เปิด <K>Chrome / Edge</K>
      </>
    ),
  },
  mac: {
    steps: [
      <>
        <K>Safari</K>: เมนู ไฟล์ (File) → <K>เพิ่มไปยัง Dock</K> (Add to Dock)
      </>,
      <>
        หรือ <K>Chrome</K>: ไอคอน <Ico icon={AppWindow} /> ท้ายช่องที่อยู่เว็บ → <K>ติดตั้ง</K>
      </>,
      <>
        เปิดแอป <K>Indy</K> จาก Dock แล้วกด <K>เปิดการแจ้งเตือน</K>
      </>,
    ],
    tip: (
      <>
        System Settings → Notifications → เลือก <K>Indy</K> (หรือ Safari/Chrome) → เปิด Allow notifications
      </>
    ),
  },
};

export default function InstallPage() {
  const platform = usePlatform();
  const standalone = useStandalone();
  const { available, install } = useInstallPrompt();
  const push = usePush(platform, standalone);
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (platform && platform !== "other" ? platform : "android");
  const home = push.role === "kitchen" ? "/kitchen" : "/admin";

  return (
    <main className="mx-auto max-w-3xl px-4 pt-6 pb-16 sm:px-6">
      <Link href={home} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-cream">
        <ArrowLeft className="size-4" /> กลับ
      </Link>

      {/* hero */}
      <section className="relative mt-4 overflow-hidden rounded-[28px] border border-brass/30 bg-gradient-to-br from-[#2a2017] via-ink-900 to-ink-900 p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-512.png" alt="" className="absolute -top-6 -right-6 size-36 rounded-[32px] opacity-90 shadow-2xl sm:size-44" />
        <div className="relative max-w-[60%] sm:max-w-none">
          <Wordmark size="sm" sub="ติดตั้งแอป" />
          <h1 className="mt-4 font-display text-[28px] leading-tight text-cream sm:text-4xl">แอป Indy สำหรับพนักงาน</h1>
          <p className="mt-2 text-sm text-cream-2">ติดตั้งครั้งเดียว เปิดเร็วเหมือนแอปจริง และได้แจ้งเตือนแม้ปิดจออยู่</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {standalone ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-jade/15 px-4 py-2 text-sm text-jade">
                <Check className="size-4" /> ติดตั้งแล้ว · กำลังใช้งานแบบแอป
              </span>
            ) : available ? (
              <Button size="lg" onClick={() => void install()}>
                <Download className="size-5" /> ติดตั้งเลย
              </Button>
            ) : (
              <span className="text-sm text-muted">ทำตามขั้นตอนด้านล่างตามเครื่องที่ใช้</span>
            )}
          </div>
        </div>
      </section>

      {/* notifications */}
      <NotifyCard push={push} platform={platform} standalone={standalone} />

      {/* how to install */}
      <section className="mt-5 rounded-[28px] border border-line bg-ink-900/80 p-5 sm:p-6">
        <h2 className="font-display text-xl text-cream">วิธีติดตั้ง</h2>
        <div className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setPicked(t.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm whitespace-nowrap transition",
                  tab === t.id ? "border-brass bg-brass/15 text-brass-hi" : "border-line-strong text-cream-2",
                )}
              >
                <Icon className="size-4" />
                {t.label}
                {platform === t.id ? <span className="rounded-full bg-jade/20 px-1.5 text-[10px] text-jade">เครื่องนี้</span> : null}
              </button>
            );
          })}
        </div>
        <ol className="mt-5 space-y-3">
          {STEPS[tab].steps.map((st, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-cream">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brass text-sm font-bold text-ink-950">{i + 1}</span>
              <span className="min-w-0 pt-0.5">{st}</span>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex gap-2 rounded-2xl bg-ink-850 px-4 py-3 text-sm leading-relaxed text-cream-2">
          <span>💡</span>
          <span>{STEPS[tab].tip}</span>
        </div>
      </section>

      {/* who gets what */}
      <section className="mt-5 grid gap-3 sm:grid-cols-2">
        <RoleCard
          icon={Crown}
          color="#e4c48d"
          title="เจ้าของร้าน · แคชเชียร์"
          lines={["เปิดแอป → เข้าหน้าร้านทันที", "แจ้งเตือน: ทุกออเดอร์ใหม่", "แจ้งเตือน: เครื่องที่ถูกบล็อกกลับมาสแกน"]}
        />
        <RoleCard
          icon={ChefHat}
          color="#e0a247"
          title="ครัว"
          lines={["เปิดแอป → เข้าจอครัวทันที", "แจ้งเตือน: เฉพาะออเดอร์ของครัวตัวเอง", "แจ้งเตือนค้างจนกว่าจะแตะ"]}
        />
      </section>
      <p className="mt-4 text-center text-xs text-muted">ทุกคนใช้แอปเดียวกัน ต่างกันที่บัญชีที่ล็อกอิน · ตั้งค่าแจ้งเตือนแยกตามเครื่อง</p>
    </main>
  );
}

function RoleCard({ icon: Icon, color, title, lines }: { icon: LucideIcon; color: string; title: string; lines: string[] }) {
  return (
    <div className="rounded-[24px] border border-line bg-ink-900/80 p-5" style={{ backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${color}1f, transparent 55%)` }}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl" style={{ background: `${color}22`, color }}>
          <Icon className="size-5" />
        </span>
        <span className="font-display text-lg text-cream">{title}</span>
      </div>
      <ul className="mt-3 space-y-1.5 text-sm text-cream-2">
        {lines.map((l) => (
          <li key={l} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0" style={{ color }} />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}

function NotifyCard({ push, platform, standalone }: { push: ReturnType<typeof usePush>; platform: Platform | null; standalone: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const s = push.state;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      await fn();
      if (ok) toast.ok(ok);
    } catch (e) {
      toast.error((e as Error).message || "ทำไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const on = s.kind === "on";
  const color = on ? "#74b08c" : s.kind === "denied" || s.kind === "unsupported" ? "#d4573f" : "#e4c48d";

  return (
    <section className="mt-5 overflow-hidden rounded-[28px] border bg-ink-900/80 p-5 sm:p-6" style={{ borderColor: `${color}55`, backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${color}1f, transparent 55%)` }}>
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl" style={{ background: `${color}22`, color }}>
          {on ? <BellRing className="size-6" /> : s.kind === "denied" ? <BellOff className="size-6" /> : <Bell className="size-6" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl text-cream">การแจ้งเตือนเครื่องนี้</h2>
          <p className="mt-0.5 text-sm text-cream-2">
            {s.kind === "loading" && "กำลังตรวจสอบ…"}
            {s.kind === "on" && "เปิดอยู่ · จะเด้งแม้ปิดแอปหรือล็อกจอ"}
            {s.kind === "off" && "ยังไม่ได้เปิด"}
            {s.kind === "denied" && "ถูกปิดไว้ในตั้งค่าเครื่อง ต้องไปเปิดอนุญาตก่อน"}
            {s.kind === "needs-install" && "บน iPhone ต้องติดตั้งแอปลงหน้าจอโฮมก่อน แล้วเปิดจากไอคอน"}
            {s.kind === "unsupported" && "เบราว์เซอร์นี้ไม่รองรับ ลองใช้ Chrome (Android/คอม) หรือ Safari (iPhone/Mac)"}
            {s.kind === "not-configured" && "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการแจ้งเตือน (ติดต่อผู้ดูแลระบบ)"}
          </p>
        </div>
        {s.kind === "loading" ? <Spinner /> : null}
      </div>

      {s.kind === "off" ? (
        <Button size="lg" className="mt-5 w-full" loading={busy} onClick={() => run(push.enable, "เปิดการแจ้งเตือนแล้ว")}>
          <Bell className="size-5" /> เปิดการแจ้งเตือน
        </Button>
      ) : null}

      {s.kind === "denied" ? (
        <div className="mt-4 rounded-2xl bg-ink-850 px-4 py-3 text-sm leading-relaxed text-cream-2">
          {platform === "ios"
            ? "ตั้งค่า → การแจ้งเตือน → Indy → อนุญาตการแจ้งเตือน"
            : platform === "android"
              ? "แตะไอคอนแม่กุญแจหน้าช่องที่อยู่เว็บ (หรือ ข้อมูลแอป) → การแจ้งเตือน → อนุญาต"
              : "คลิกไอคอนแม่กุญแจหน้าช่องที่อยู่เว็บ → Notifications → Allow แล้วโหลดหน้าใหม่"}
        </div>
      ) : null}

      {s.kind === "needs-install" && !standalone ? (
        <div className="mt-4 rounded-2xl bg-ink-850 px-4 py-3 text-sm text-cream-2">ดูขั้นตอนในแท็บ iPhone / iPad ด้านล่าง</div>
      ) : null}

      {s.kind === "on" ? (
        <div className="mt-5 space-y-3">
          <Pref
            label="ออเดอร์ใหม่"
            hint={push.role === "kitchen" ? "เฉพาะครัวของบัญชีนี้" : "ทุกโต๊ะ"}
            checked={s.notifyOrders}
            onChange={(v) => void run(() => push.setPrefs({ notifyOrders: v, notifyAlerts: s.notifyAlerts }))}
          />
          {push.role === "admin" ? (
            <Pref label="เครื่องที่ถูกบล็อกกลับมาสแกน" hint="แจ้งทันทีพร้อมเหตุผล" checked={s.notifyAlerts} onChange={(v) => void run(() => push.setPrefs({ notifyOrders: s.notifyOrders, notifyAlerts: v }))} />
          ) : null}
          <div className="flex gap-2 pt-1">
            <Button className="flex-1" loading={busy} onClick={() => run(push.test, "ส่งแล้ว ดูที่แถบแจ้งเตือน")}>
              <BellRing className="size-4" /> ส่งแจ้งเตือนทดสอบ
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => run(push.disable, "ปิดการแจ้งเตือนแล้ว")}>
              ปิด
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Pref({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-ink-900 px-4 py-3">
      <div>
        <div className="text-[15px] text-cream">{label}</div>
        <div className="text-xs text-muted">{hint}</div>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}
