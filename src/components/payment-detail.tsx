"use client";
import { Banknote, CircleCheck, Clock3, ExternalLink, Landmark, TriangleAlert, UserRound, Utensils, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useLive } from "@/lib/rpc-client";
import { DishArt } from "./brand";
import { Baht, FullLoader, IconButton, Sheet, cn, dateTime } from "./ui";

const CASH = "#b8862c";
const TRANSFER = "#3a8bd6";

/** Modal with the slip photo (or cash details) and exactly which dishes that payment covered. */
export function PaymentDetailSheet({ paymentId, onClose }: { paymentId: number | null; onClose: () => void }) {
  return (
    <Sheet open={paymentId !== null} onClose={onClose} wide>
      {paymentId !== null ? <Body key={paymentId} initialId={paymentId} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Body({ initialId, onClose }: { initialId: number; onClose: () => void }) {
  const [pid, setPid] = useState(initialId);
  const { data, error } = useLive("admin.payment", { paymentId: pid }, { pollSec: 3600 });
  const [zoom, setZoom] = useState(false);

  if (error && !data) return <p className="p-8 text-center text-muted">{error.message}</p>;
  if (!data || data.id !== pid) return <FullLoader />;

  const color = data.method === "cash" ? CASH : TRANSFER;
  const status = data.voidedAt
    ? { label: "ยกเลิกแล้ว", c: "#d4573f" }
    : data.method === "cash"
      ? { label: "เงินสด", c: CASH }
      : data.slipVerified
        ? { label: "ตรวจสลิปแล้ว", c: "#74b08c" }
        : { label: "ตรวจด้วยตาเอง", c: "#e0a247" };
  const dishes = data.lines.reduce((a, l) => a + l.qty, 0);

  return (
    <div className="relative">
      <IconButton label="ปิด" onClick={onClose} className="absolute top-3 right-3 z-10 bg-ink-950/60 backdrop-blur">
        <X className="size-5" />
      </IconButton>

      <div className="grid sm:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        {/* ---------- slip / cash ---------- */}
        <div className="border-b border-line bg-ink-950/60 p-5 sm:border-r sm:border-b-0">
          {data.method === "transfer" && data.slipUrl ? (
            <button onClick={() => setZoom(true)} className="group relative block w-full overflow-hidden rounded-2xl bg-white" title="ดูรูปใหญ่">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={data.slipUrl} alt="สลิปโอนเงิน" className="mx-auto max-h-[52vh] w-full object-contain sm:max-h-[60vh]" />
              <span className="absolute right-2 bottom-2 rounded-full bg-ink-950/70 px-2.5 py-1 text-xs text-cream opacity-0 transition group-hover:opacity-100">แตะเพื่อขยาย</span>
            </button>
          ) : (
            <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-line" style={{ backgroundImage: `radial-gradient(100% 80% at 50% 0%, ${color}2e, transparent 70%)` }}>
              <span className="grid size-16 place-items-center rounded-full" style={{ background: `${color}26`, color }}>
                {data.method === "cash" ? <Banknote className="size-8" strokeWidth={1.5} /> : <Landmark className="size-8" strokeWidth={1.5} />}
              </span>
              {data.method === "cash" ? (
                <div className="space-y-1 text-center text-sm">
                  <div className="text-muted">รับมา</div>
                  <Baht value={data.cashReceived ?? data.amount} className="font-display text-2xl text-cream" />
                  <div className="pt-2 text-muted">ทอน</div>
                  <Baht value={data.changeGiven ?? 0} className="font-display text-2xl text-jade" />
                </div>
              ) : (
                <div className="text-sm text-muted">ไม่มีรูปสลิป</div>
              )}
            </div>
          )}
          {data.slipUrl ? (
            <a href={data.slipUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted hover:text-brass">
              <ExternalLink className="size-3.5" /> เปิดไฟล์ต้นฉบับ
            </a>
          ) : null}
        </div>

        {/* ---------- details ---------- */}
        <div className="min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 pr-12">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium" style={{ background: `${color}26`, color }}>
              {data.method === "cash" ? <Banknote className="size-3.5" /> : <Landmark className="size-3.5" />}
              {data.method === "cash" ? "เงินสด" : "โอนพร้อมเพย์"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium" style={{ background: `${status.c}26`, color: status.c }}>
              {data.voidedAt ? <TriangleAlert className="size-3.5" /> : <CircleCheck className="size-3.5" />}
              {status.label}
            </span>
          </div>
          <Baht value={data.amount} className={cn("mt-3 block font-display text-[44px] leading-tight text-brass-hi", data.voidedAt && "line-through opacity-60")} />

          {data.voidedAt ? (
            <div className="mt-3 rounded-2xl border border-chili/40 bg-chili/10 px-4 py-3 text-sm text-[#f6b4a5]">
              ยกเลิกเมื่อ {dateTime(data.voidedAt)}
              {data.voidedBy ? ` โดย ${data.voidedBy}` : ""}
              {data.voidReason ? <div className="mt-0.5 text-cream-2">“{data.voidReason}”</div> : null}
            </div>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <Info icon={<Utensils className="size-4" />} label="โต๊ะ" value={data.tableName} />
            <Info icon={<Clock3 className="size-4" />} label="เวลารับเงิน" value={dateTime(data.createdAt)} />
            <Info icon={<UserRound className="size-4" />} label="รับเงินโดย" value={data.receivedBy ?? "-"} />
            <Info icon={<Utensils className="size-4" />} label="จำนวน" value={`${dishes} ที่ · ${data.lines.length} รายการ`} />
          </div>

          <div className="mt-5">
            <div className="mb-2 text-xs tracking-[0.2em] text-brass">รายการที่จ่ายในครั้งนี้</div>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {data.lines.map((l) => (
                <li key={l.orderItemId} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="relative shrink-0">
                    <DishArt src={l.imageUrl} name={l.name} category="" className="size-12" rounded="rounded-xl" />
                    <span className="absolute -right-1.5 -bottom-1.5 grid min-w-5 place-items-center rounded-full bg-brass px-1 text-xs leading-5 font-bold text-ink-950 ring-2 ring-ink-900 tabular-nums">{l.qty}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] text-cream">{l.name}</div>
                    {l.options.length ? <div className="truncate text-xs text-cream-2">{l.options.map((o) => (o.count > 1 ? `${o.choice}×${o.count}` : o.choice)).join(" · ")}</div> : null}
                    {l.note ? <div className="truncate text-xs text-brass">“{l.note}”</div> : null}
                    <div className="text-[11px] text-muted tabular-nums">
                      {l.qty} × ฿{(l.unitPrice / 100).toLocaleString()} · สั่ง {dateTime(l.orderedAt)}
                    </div>
                  </div>
                  <Baht value={l.amount} className="text-cream" />
                </li>
              ))}
              <li className="flex items-baseline justify-between px-3 py-3">
                <span className="text-sm text-cream-2">รวม</span>
                <Baht value={data.amount} className="font-display text-xl text-brass-hi" />
              </li>
            </ul>
          </div>

          {data.siblings.length > 1 ? (
            <div className="mt-5">
              <div className="mb-2 text-xs tracking-[0.2em] text-brass">บิลนี้แยกจ่าย {data.siblings.length} ครั้ง</div>
              <div className="flex flex-wrap gap-2">
                {data.siblings.map((sb, i) => (
                  <button
                    key={sb.id}
                    onClick={() => setPid(sb.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition",
                      sb.id === data.id ? "border-brass bg-brass/15 text-brass-hi" : "border-line-strong text-cream-2 hover:border-brass/40",
                      sb.voidedAt && "line-through opacity-50",
                    )}
                  >
                    <span className="size-2 rounded-full" style={{ background: sb.method === "cash" ? CASH : TRANSFER }} />
                    ครั้งที่ {i + 1} · <Baht value={sb.amount} />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <Link href={`/admin/s/${data.sessionId}`} className="mt-6 inline-flex items-center gap-1.5 text-sm text-brass hover:text-brass-hi">
            ดูบิลทั้งโต๊ะ <ExternalLink className="size-3.5" />
          </Link>
        </div>
      </div>

      {zoom && data.slipUrl ? (
        <button onClick={() => setZoom(false)} className="fixed inset-0 z-[70] grid animate-fade place-items-center bg-black/90 p-4" aria-label="ปิดรูป">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={data.slipUrl} alt="สลิปโอนเงิน" className="max-h-full max-w-full rounded-xl object-contain" />
        </button>
      ) : null}
    </div>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink-850 px-3 py-2">
      <div className="flex items-center gap-1.5 text-[11px] text-muted">
        <span className="text-brass">{icon}</span>
        {label}
      </div>
      <div className="mt-0.5 truncate text-cream">{value}</div>
    </div>
  );
}
