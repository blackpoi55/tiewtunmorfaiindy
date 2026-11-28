"use client";
import { Banknote, Landmark, ReceiptText } from "lucide-react";
import { useMemo, useState } from "react";
import { PaymentDetailSheet } from "@/components/payment-detail";
import { Baht, Card, Empty, FullLoader, Input, Pill, Segmented, cn, dateTime } from "@/components/ui";
import { formatBaht } from "@/lib/money";
import { useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

type Report = RpcOut<"admin.report">;

/* validated (dataviz validate_palette, dark surface #15120f): CVD ΔE 23.8, all checks pass */
const CASH = "#b8862c";
const TRANSFER = "#3a8bd6";

const bkk = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
function range(preset: string): [string, string] {
  const now = new Date();
  const today = bkk(now);
  const day = (n: number) => bkk(new Date(now.getTime() - n * 86400_000));
  if (preset === "today") return [today, today];
  if (preset === "yesterday") return [day(1), day(1)];
  if (preset === "7d") return [day(6), today];
  if (preset === "month") return [`${today.slice(0, 7)}-01`, today];
  return [day(29), today];
}

export default function ReportsPage() {
  const [preset, setPreset] = useState("today");
  const [custom, setCustom] = useState<[string, string]>(range("7d"));
  const [from, to] = preset === "custom" ? custom : range(preset);
  const { data } = useLive("admin.report", { from, to }, { pollSec: 30 });
  const [section, setSection] = useState<"top" | "slips" | "cancel">("top");

  return (
    <div>
      <PageHeader title="รายงาน" sub={from === to ? from : `${from} – ${to}`} />
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-8">
        <Segmented
          value={preset}
          onChange={setPreset}
          options={[
            { value: "today", label: "วันนี้" },
            { value: "yesterday", label: "เมื่อวาน" },
            { value: "7d", label: "7 วัน" },
            { value: "month", label: "เดือนนี้" },
            { value: "custom", label: "เลือกเอง" },
          ]}
        />
        {preset === "custom" ? (
          <div className="flex items-center gap-2">
            <Input type="date" className="h-10 w-40" value={custom[0]} onChange={(e) => setCustom([e.target.value, custom[1]])} />
            <span className="text-muted">–</span>
            <Input type="date" className="h-10 w-40" value={custom[1]} onChange={(e) => setCustom([custom[0], e.target.value])} />
          </div>
        ) : null}
      </div>

      {!data ? (
        <FullLoader />
      ) : (
        <div className="space-y-5 px-4 pt-5 pb-10 sm:px-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="ยอดขาย" value={<Baht value={data.totals.total} />} hero />
            <Stat label="เงินสด" value={<Baht value={data.totals.cash} />} icon={<Banknote className="size-4" />} swatch={CASH} />
            <Stat label="โอน" value={<Baht value={data.totals.transfer} />} icon={<Landmark className="size-4" />} swatch={TRANSFER} />
            <Stat label="จำนวนบิล" value={data.totals.bills} icon={<ReceiptText className="size-4" />} />
          </div>

          {data.byDay.length > 1 ? <DailyChart data={data} /> : null}

          <Segmented
            value={section}
            onChange={setSection}
            options={[
              { value: "top", label: "ขายดี" },
              { value: "slips", label: `สลิป (${data.slips.length})` },
              { value: "cancel", label: `ยกเลิก (${data.cancelled.length + data.voided.length})` },
            ]}
          />
          {section === "top" ? <TopItems data={data} /> : section === "slips" ? <Slips data={data} /> : <Cancelled data={data} />}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, icon, swatch, hero }: { label: string; value: React.ReactNode; icon?: React.ReactNode; swatch?: string; hero?: boolean }) {
  return (
    <Card className={cn("p-5", hero && "border-brass/30 bg-brass/[0.06]")}>
      <div className="flex items-center gap-2 text-sm text-cream-2">
        {swatch ? <span className="size-2.5 rounded-sm" style={{ background: swatch }} /> : null}
        {icon ? <span className="text-muted">{icon}</span> : null}
        {label}
      </div>
      <div className={cn("mt-2 font-display tabular-nums", hero ? "text-4xl text-brass-hi" : "text-3xl text-cream")}>{value}</div>
    </Card>
  );
}

function DailyChart({ data }: { data: Report }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...data.byDay.map((d) => d.cash + d.transfer));
  const H = 180;
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
        <span className="font-medium text-cream">ยอดขายรายวัน</span>
        <span className="flex items-center gap-1.5 text-cream-2">
          <span className="size-2.5 rounded-sm" style={{ background: CASH }} /> เงินสด
        </span>
        <span className="flex items-center gap-1.5 text-cream-2">
          <span className="size-2.5 rounded-sm" style={{ background: TRANSFER }} /> โอน
        </span>
        <button className="ml-auto text-xs text-muted underline" onClick={() => setTable((t) => !t)}>
          {table ? "ดูกราฟ" : "ดูเป็นตาราง"}
        </button>
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-1 font-normal">วัน</th>
              <th className="py-1 text-right font-normal">เงินสด</th>
              <th className="py-1 text-right font-normal">โอน</th>
              <th className="py-1 text-right font-normal">รวม</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {data.byDay.map((d) => (
              <tr key={d.day} className="border-t border-line">
                <td className="py-1.5">{d.day}</td>
                <td className="py-1.5 text-right">{formatBaht(d.cash)}</td>
                <td className="py-1.5 text-right">{formatBaht(d.transfer)}</td>
                <td className="py-1.5 text-right text-cream">{formatBaht(d.cash + d.transfer)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <div className="flex items-end gap-[2px] border-b border-line-strong" style={{ height: H }} onMouseLeave={() => setHover(null)}>
            {data.byDay.map((d, i) => {
              const total = d.cash + d.transfer;
              const hc = (d.cash / max) * (H - 8);
              const ht = (d.transfer / max) * (H - 8);
              return (
                <div key={d.day} className="group relative flex h-full flex-1 cursor-default flex-col justify-end" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)}>
                  <div className={cn("mx-auto flex w-full max-w-10 flex-col justify-end gap-[2px] transition-opacity", hover !== null && hover !== i && "opacity-40")}>
                    {d.transfer ? <div className="rounded-t-[4px]" style={{ height: ht, background: TRANSFER }} /> : null}
                    {d.cash ? <div className={cn(!d.transfer && "rounded-t-[4px]")} style={{ height: hc, background: CASH }} /> : null}
                  </div>
                  {hover === i ? (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-max -translate-x-1/2 rounded-xl border border-line-strong bg-ink-850 px-3 py-2 text-xs shadow-xl">
                      <div className="mb-1 text-muted">{d.day}</div>
                      <div className="flex items-center gap-1.5">
                        <span className="size-2 rounded-sm" style={{ background: CASH }} /> เงินสด <b className="ml-auto pl-3 tabular-nums">{formatBaht(d.cash)}</b>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="size-2 rounded-sm" style={{ background: TRANSFER }} /> โอน <b className="ml-auto pl-3 tabular-nums">{formatBaht(d.transfer)}</b>
                      </div>
                      <div className="mt-1 border-t border-line pt-1 text-cream">
                        รวม <b className="float-right tabular-nums">{formatBaht(total)}</b>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-muted tabular-nums">
            <span>{data.byDay[0].day.slice(5)}</span>
            <span>{data.byDay[data.byDay.length - 1].day.slice(5)}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

function TopItems({ data }: { data: Report }) {
  const max = Math.max(1, ...data.top.map((t) => t.qty));
  if (!data.top.length) return <Card><Empty title="ยังไม่มียอดขายในช่วงนี้" /></Card>;
  return (
    <Card className="space-y-3 p-5">
      {data.top.map((t, i) => (
        <div key={t.name} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span className="text-right font-display text-muted tabular-nums">{i + 1}</span>
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-cream">{t.name}</span>
              <span className="shrink-0 text-cream-2 tabular-nums">{t.qty} ที่</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-ink-800">
              <div className="h-2 rounded-full" style={{ width: `${(t.qty / max) * 100}%`, background: CASH }} />
            </div>
          </div>
          <Baht value={t.amount} className="w-20 text-right text-cream" />
        </div>
      ))}
    </Card>
  );
}

function Slips({ data }: { data: Report }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!data.slips.length) return <Card><Empty title="ไม่มีสลิปในช่วงนี้" /></Card>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <PaymentDetailSheet paymentId={open} onClose={() => setOpen(null)} />
      {data.slips.map((s) => (
        <button
          key={s.id}
          onClick={() => setOpen(s.id)}
          className={cn("overflow-hidden rounded-2xl border border-line bg-ink-900 text-left transition hover:-translate-y-0.5 hover:border-brass/50", s.voidedAt && "opacity-40")}
        >
          {s.slipUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.slipUrl} alt="สลิป" className="aspect-[3/4] w-full object-cover" loading="lazy" />
          ) : (
            <div className="aspect-[3/4]" />
          )}
          <div className="space-y-1 p-3 text-xs">
            <div className="flex items-center justify-between">
              <Baht value={s.amount} className="text-sm font-medium text-cream" />
              {s.voidedAt ? <Pill tone="chili">ยกเลิก</Pill> : s.slipVerified ? <Pill tone="jade">ตรวจแล้ว</Pill> : <Pill tone="amber">ตรวจเอง</Pill>}
            </div>
            <div className="text-muted">
              {s.tableName} · {dateTime(s.createdAt)}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function Cancelled({ data }: { data: Report }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(
    () => [
      ...data.cancelled.map((c) => ({ key: `c${c.id}`, at: c.at ?? "", title: `${c.qty}× ${c.name}`, amount: c.amount, sub: `${c.tableName} · ${c.by ?? "-"}`, reason: c.reason ?? "", kind: "รายการ", paymentId: null as number | null })),
      ...data.voided.map((v) => ({ key: `v${v.id}`, at: v.at ?? "", title: v.method === "cash" ? "ยกเลิกรับเงินสด" : "ยกเลิกรับโอน", amount: v.amount, sub: "", reason: v.reason ?? "", kind: "การชำระ", paymentId: v.id })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
    [data],
  );
  if (!rows.length) return <Card><Empty title="ไม่มีรายการยกเลิก" /></Card>;
  return (
    <Card className="divide-y divide-line">
      <PaymentDetailSheet paymentId={open} onClose={() => setOpen(null)} />
      {rows.map((r) => (
        <div
          key={r.key}
          onClick={r.paymentId ? () => setOpen(r.paymentId) : undefined}
          className={cn("flex items-start gap-3 px-5 py-3 text-sm", r.paymentId && "cursor-pointer hover:bg-ink-850")}
        >
          <Pill tone={r.kind === "การชำระ" ? "amber" : "neutral"}>{r.kind}</Pill>
          <div className="min-w-0 flex-1">
            <div className="text-cream">{r.title}</div>
            <div className="text-xs text-muted">
              {dateTime(r.at)}
              {r.sub ? ` · ${r.sub}` : ""}
            </div>
            {r.reason ? <div className="text-xs text-cream-2">“{r.reason}”</div> : null}
          </div>
          <Baht value={r.amount} className="text-cream-2" />
        </div>
      ))}
    </Card>
  );
}
