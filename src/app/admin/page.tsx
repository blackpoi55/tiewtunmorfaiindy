"use client";
import { AlertTriangle, ChefHat, Clock3, Plus, ShieldAlert, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DishArt, TableArt } from "@/components/brand";
import { QrImage, tableUrl } from "@/components/qr";
import { Baht, Button, ConfirmDialog, FullLoader, Sheet, cn, dateTime, timeAgo, useNow, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";

type Overview = RpcOut<"admin.overview">;
type T = Overview["tables"][number];
type Status = "free" | "seated" | "new" | "cooking" | "served" | "idle";

const STATUS: Record<Status, { label: string; color: string }> = {
  free: { label: "ว่าง", color: "#5a4f43" },
  seated: { label: "นั่งแล้ว · ยังไม่สั่ง", color: "#6aa7d8" },
  new: { label: "ออเดอร์ใหม่", color: "#e4c48d" },
  cooking: { label: "กำลังทำ", color: "#e0a247" },
  served: { label: "เสิร์ฟครบ · รอเช็คบิล", color: "#74b08c" },
  idle: { label: "ค้างนาน", color: "#d4573f" },
};

function statusOf(t: T): Status {
  const s = t.session;
  if (!s) return "free";
  if (s.idle) return "idle";
  if (s.newCount) return "new";
  if (s.cookingCount) return "cooking";
  if (s.doneCount) return "served";
  return "seated";
}

function greeting(now: number) {
  const h = new Date(now + 7 * 3600_000).getUTCHours();
  return h < 11 ? "สวัสดีตอนเช้า" : h < 16 ? "สวัสดีตอนบ่าย" : h < 19 ? "สวัสดีตอนเย็น" : "สวัสดีตอนค่ำ";
}

export default function FloorPage() {
  const { data, reload } = useLive("admin.overview", undefined, { push: true });
  const [opening, setOpening] = useState<T | null>(null);
  const [qr, setQr] = useState<{ name: string; token: string } | null>(null);
  const router = useRouter();
  const toast = useToast();
  const now = useNow(30_000);

  if (!data) return <FullLoader />;
  const busy = data.tables.filter((t) => t.session);
  const owed = busy.reduce((a, t) => a + (t.session?.outstanding ?? 0), 0);
  const queue = busy.reduce((a, t) => a + (t.session?.newCount ?? 0) + (t.session?.cookingCount ?? 0), 0);
  const counts = data.tables.reduce<Record<Status, number>>((m, t) => ((m[statusOf(t)] += 1), m), { free: 0, seated: 0, new: 0, cooking: 0, served: 0, idle: 0 });
  const occupancy = data.tables.length ? busy.length / data.tables.length : 0;
  const today = new Date(now).toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Bangkok" });

  return (
    <div className="px-4 pt-6 pb-10 sm:px-8 lg:pt-8">
      {/* ---------- header ---------- */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="relative col-span-3 overflow-hidden rounded-[26px] border border-brass/25 bg-gradient-to-br from-[#2a2017] via-ink-900 to-ink-900 p-5 sm:p-6 xl:col-span-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/menu-art/hotpot-mix.svg" alt="" className="pointer-events-none absolute -top-8 -right-12 size-40 rounded-full opacity-80 sm:size-60" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink-900 via-ink-900/80 to-transparent" />
          <div className="relative">
            <div className="text-sm text-brass">{greeting(now)}</div>
            <div className="text-xs text-muted">{today}</div>
            <div className="mt-3 text-xs tracking-[0.2em] text-cream-2 sm:mt-5">ยอดขายวันนี้</div>
            <Baht value={data.today.sales} className="font-display text-[36px] leading-tight text-brass-hi sm:text-[44px]" />
            <div className="text-sm text-muted">{data.today.bills} บิลที่ชำระแล้ว</div>
          </div>
        </div>

        <StatCard
          icon={<Users className="size-5" />}
          color="#6aa7d8"
          label="โต๊ะมีลูกค้า"
          value={
            <>
              {busy.length}
              <span className="text-lg text-muted">/{data.tables.length}</span>
            </>
          }
          extra={<Ring value={occupancy} color="#6aa7d8" />}
        />
        <StatCard
          icon={<ChefHat className="size-5" />}
          color="#e0a247"
          label="รอครัว"
          value={
            <>
              {queue}
              <span className="ml-1 text-base text-muted">จาน</span>
            </>
          }
          extra={counts.new ? <span className="rounded-full bg-brass/20 px-2.5 py-1 text-xs text-brass-hi">ใหม่ {counts.new} โต๊ะ</span> : null}
        />
        <StatCard icon={<Wallet className="size-5" />} color="#74b08c" label="ยอดค้างชำระ" value={<Baht value={owed} />} extra={counts.served ? <span className="rounded-full bg-jade/15 px-2.5 py-1 text-xs text-jade">รอเช็คบิล {counts.served}</span> : null} />
      </div>

      {/* ---------- warnings ---------- */}
      <div className="mt-4 space-y-3">
        {!data.promptpayReady ? (
          <Link href="/admin/settings" className="flex items-center gap-3 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
            <Wallet className="size-5" /> ยังไม่ได้ใส่เบอร์พร้อมเพย์ · แตะเพื่อตั้งค่า
          </Link>
        ) : null}
        {data.alerts.map((a) => (
          <div key={a.id} className={cn("flex animate-rise items-start gap-3 rounded-2xl border px-4 py-3.5", a.kind === "blocked" ? "border-chili/50 bg-chili/10" : "border-amber/40 bg-amber/10")}>
            {a.kind === "blocked" ? <ShieldAlert className="mt-0.5 size-5 shrink-0 text-chili" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber" />}
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold text-cream">
                {a.kind === "blocked" ? "เครื่องที่ถูกบล็อกสแกน" : "อาจเป็นเครื่องที่เคยถูกบล็อก"} · {a.tableName ?? "-"}
              </div>
              <div className="mt-0.5 text-cream-2">
                {a.reason}
                {a.note ? <span className="text-muted"> · {a.note}</span> : null}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                บล็อกเมื่อ {dateTime(a.blockedAt)} · สแกนเมื่อ {timeAgo(a.createdAt, now)}ที่แล้ว
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await rpc("admin.ackAlert", { alertId: a.id });
                void reload();
              }}
            >
              รับทราบ
            </Button>
          </div>
        ))}
      </div>

      {/* ---------- legend ---------- */}
      <div className="mt-7 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="mr-2 font-display text-2xl text-cream">โต๊ะ</h2>
        {(Object.keys(STATUS) as Status[]).map((k) => (
          <span key={k} className={cn("flex items-center gap-1.5 text-xs", counts[k] ? "text-cream-2" : "text-muted/60")}>
            <span className="size-2.5 rounded-full" style={{ background: STATUS[k].color }} />
            {STATUS[k].label}
            <b className="tabular-nums">{counts[k]}</b>
          </span>
        ))}
      </div>

      {/* ---------- tables ---------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {data.tables.map((t) => (
          <TableTile key={t.id} t={t} now={now} onClick={() => (t.session ? router.push(`/admin/s/${t.session.id}`) : setOpening(t))} />
        ))}
      </div>

      <ConfirmDialog
        open={!!opening}
        title={`เปิด${opening?.name ?? ""}`}
        body={data.qrMode === "per_session" ? "ระบบจะสร้าง QR ใหม่ให้ลูกค้าสแกน" : "ลูกค้าสแกน QR ที่โต๊ะแล้วสั่งได้เลย"}
        confirmLabel="เปิดโต๊ะ"
        onClose={() => setOpening(null)}
        onConfirm={async () => {
          const t = opening!;
          const r = await rpc("admin.openTable", { tableId: t.id });
          toast.ok(`เปิด${t.name}แล้ว`);
          if (data.qrMode === "per_session") {
            const d = await rpc("admin.session", { sessionId: r.sessionId });
            if (d.session.qrToken) setQr({ name: t.name, token: d.session.qrToken });
          }
          void reload();
        }}
      />

      <Sheet open={!!qr} onClose={() => setQr(null)} title={qr?.name}>
        {qr ? (
          <div className="flex flex-col items-center gap-4 px-6 pb-8">
            <QrImage value={tableUrl(qr.token)} className="w-full max-w-xs" />
            <p className="text-sm text-cream-2">ให้ลูกค้าสแกนเพื่อสั่งอาหาร</p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

function StatCard({ icon, color, label, value, extra }: { icon: React.ReactNode; color: string; label: string; value: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div
      className="flex flex-col justify-between gap-2 rounded-[22px] border border-line bg-ink-900/80 p-3 sm:gap-4 sm:rounded-[26px] sm:p-5"
      style={{ backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${color}1f, transparent 55%)` }}
    >
      <div className="flex items-center justify-between">
        <span className="grid size-8 place-items-center rounded-xl sm:size-10 sm:rounded-2xl [&>svg]:size-4 sm:[&>svg]:size-5" style={{ background: `${color}22`, color }}>
          {icon}
        </span>
        <span className="hidden sm:block">{extra}</span>
      </div>
      <div className="min-w-0">
        <div className="truncate text-xs text-cream-2 sm:text-sm">{label}</div>
        <div className="truncate font-display text-[22px] leading-tight text-cream tabular-nums sm:text-[34px]">{value}</div>
      </div>
    </div>
  );
}

function Ring({ value, color }: { value: number; color: string }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 40 40" className="size-10 -rotate-90">
      <circle cx="20" cy="20" r={r} fill="none" stroke="#2e2720" strokeWidth="5" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} />
    </svg>
  );
}

function TableTile({ t, now, onClick }: { t: T; now: number; onClick: () => void }) {
  const st = statusOf(t);
  const { color, label } = STATUS[st];
  const s = t.session;

  if (!s) {
    return (
      <button
        onClick={onClick}
        className="group relative flex min-h-48 flex-col rounded-[24px] border border-dashed border-line-strong p-4 text-left transition hover:border-brass/50 hover:bg-ink-900/60"
      >
        <span className="font-display text-2xl text-cream-2 group-hover:text-cream">{t.name}</span>
        <TableArt className="mx-auto my-2 h-16 w-auto opacity-70 transition group-hover:opacity-100" />
        <span className="mt-auto flex items-center justify-between text-sm text-muted">
          ว่าง · แตะเพื่อเปิด
          <span className="grid size-8 place-items-center rounded-full border border-line-strong text-cream-2 transition group-hover:border-brass group-hover:bg-brass group-hover:text-ink-950">
            <Plus className="size-4" />
          </span>
        </span>
      </button>
    );
  }

  const total = s.newCount + s.cookingCount + s.doneCount;
  const seg = (n: number) => `${total ? (n / total) * 100 : 0}%`;

  return (
    <button
      onClick={onClick}
      className={cn("group relative flex min-h-48 flex-col overflow-hidden rounded-[24px] border bg-ink-900 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-20px_rgba(0,0,0,.8)]", st === "new" && "animate-pulse-ring")}
      style={{ borderColor: `${color}80`, backgroundImage: `radial-gradient(130% 90% at 100% 0%, ${color}2b, transparent 58%)` }}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-2xl leading-none text-cream">{t.name}</span>
        <span className="flex items-center gap-1 text-[11px] text-muted tabular-nums">
          <Clock3 className="size-3.5" />
          {timeAgo(s.openedAt, now)}
        </span>
      </div>
      <span className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium" style={{ background: `${color}26`, color }}>
        <span className={cn("size-1.5 rounded-full", (st === "new" || st === "cooking") && "animate-pulse")} style={{ background: color }} />
        {label}
      </span>

      <div className="my-3 flex min-h-11 items-center">
        {s.thumbs.length ? (
          <div className="flex items-center">
            {s.thumbs.map((d, i) => (
              <span key={d.name} className="-ml-2 first:ml-0 rounded-full ring-[3px] ring-ink-900" style={{ zIndex: 10 - i }} title={d.name}>
                <DishArt src={d.url} name={d.name} category="" className="size-11" rounded="rounded-full" />
              </span>
            ))}
            {s.dishes > s.thumbs.length ? <span className="ml-2 text-xs text-muted">+{s.dishes - s.thumbs.length}</span> : null}
          </div>
        ) : (
          <TableArt color={color} busy className="h-11 w-auto" />
        )}
      </div>

      {total ? (
        <div className="mb-3">
          <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-ink-800">
            {s.doneCount ? <span style={{ width: seg(s.doneCount), background: STATUS.served.color }} /> : null}
            {s.cookingCount ? <span style={{ width: seg(s.cookingCount), background: STATUS.cooking.color }} /> : null}
            {s.newCount ? <span style={{ width: seg(s.newCount), background: STATUS.new.color }} /> : null}
          </div>
          <div className="mt-1 text-[11px] text-muted tabular-nums">
            เสิร์ฟแล้ว {s.doneCount}/{total}
          </div>
        </div>
      ) : null}

      <div className="mt-auto flex items-baseline justify-between">
        <span className="text-xs text-muted">ค้างชำระ</span>
        <Baht value={s.outstanding} className="font-display text-2xl text-brass-hi" />
      </div>
    </button>
  );
}
