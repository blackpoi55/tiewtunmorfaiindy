"use client";
import { AlertTriangle, Clock3, Plus, ShieldAlert, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { QrImage, tableUrl } from "@/components/qr";
import { Baht, Button, ConfirmDialog, FullLoader, Sheet, cn, dateTime, timeAgo, useNow, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "./shell";

type Overview = RpcOut<"admin.overview">;
type T = Overview["tables"][number];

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

  return (
    <div>
      <PageHeader
        title="หน้าร้าน"
        sub={
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              มีลูกค้า <b className="text-cream">{busy.length}</b>/{data.tables.length} โต๊ะ
            </span>
            <span>
              ยอดค้าง <Baht value={owed} className="font-semibold text-brass-hi" />
            </span>
          </span>
        }
      />

      <div className="space-y-3 px-4 sm:px-8">
        {!data.promptpayReady ? (
          <Link href="/admin/settings" className="flex items-center gap-3 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
            <Wallet className="size-5" /> ยังไม่ได้ใส่เบอร์พร้อมเพย์ · แตะเพื่อตั้งค่า
          </Link>
        ) : null}
        {data.alerts.map((a) => (
          <div
            key={a.id}
            className={cn(
              "flex animate-rise items-start gap-3 rounded-2xl border px-4 py-3.5",
              a.kind === "blocked" ? "border-chili/50 bg-chili/10" : "border-amber/40 bg-amber/10",
            )}
          >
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

      <div className="grid grid-cols-2 gap-3 px-4 pt-4 pb-8 sm:grid-cols-3 sm:px-8 md:grid-cols-4 xl:grid-cols-5">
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

function TableTile({ t, now, onClick }: { t: T; now: number; onClick: () => void }) {
  const s = t.session;
  if (!s) {
    return (
      <button
        onClick={onClick}
        className="group flex min-h-36 flex-col justify-between rounded-[22px] border border-dashed border-line-strong p-4 text-left transition hover:border-brass/50 hover:bg-ink-900/60"
      >
        <span className="font-display text-2xl text-cream-2 group-hover:text-cream">{t.name}</span>
        <span className="flex items-center justify-between text-sm text-muted">
          ว่าง
          <span className="grid size-8 place-items-center rounded-full border border-line-strong text-cream-2 group-hover:border-brass group-hover:text-brass">
            <Plus className="size-4" />
          </span>
        </span>
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative flex min-h-36 flex-col justify-between overflow-hidden rounded-[22px] border bg-ink-900 p-4 text-left transition hover:bg-ink-850",
        s.idle ? "border-chili/50" : s.newCount ? "border-brass/60" : "border-line-strong",
      )}
    >
      {s.newCount ? <span className="absolute top-0 right-0 h-full w-1 bg-brass" /> : null}
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-2xl text-cream">{t.name}</span>
        <span className="flex items-center gap-1 text-xs text-muted tabular-nums">
          <Clock3 className="size-3.5" />
          {timeAgo(s.openedAt, now)}
        </span>
      </div>
      <div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {s.newCount ? <span className="rounded-full bg-brass/20 px-2 py-0.5 text-brass-hi">ใหม่ {s.newCount}</span> : null}
          {s.cookingCount ? <span className="rounded-full bg-amber/15 px-2 py-0.5 text-amber">ทำ {s.cookingCount}</span> : null}
          {s.doneCount ? <span className="rounded-full bg-jade/15 px-2 py-0.5 text-jade">เสิร์ฟ {s.doneCount}</span> : null}
          {s.idle ? <span className="rounded-full bg-chili/20 px-2 py-0.5 text-[#f08a73]">ค้างนาน</span> : null}
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-xs text-muted">ค้างชำระ</span>
          <Baht value={s.outstanding} className="font-display text-xl text-brass-hi" />
        </div>
      </div>
    </button>
  );
}
