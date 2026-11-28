"use client";
import { ArrowLeft, ArrowRightLeft, Banknote, Camera, CircleCheck, Clock3, Landmark, QrCode, ReceiptText, ShieldBan, TimerReset, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { DishArt, TableArt } from "@/components/brand";
import { PaymentDetailSheet } from "@/components/payment-detail";
import { QrImage, tableUrl } from "@/components/qr";
import { Baht, Button, Checkbox, ConfirmDialog, Empty, FullLoader, IconButton, Input, Pill, Segmented, Sheet, Spinner, Stepper, cn, clock, timeAgo, useNow, useToast } from "@/components/ui";
import { readSlipQr, uploadImage } from "@/lib/image-client";
import { formatBaht } from "@/lib/money";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../../shell";

type Detail = RpcOut<"admin.session">;
type Item = Detail["items"][number];

const STATUS_TONE = { new: ["brass", "รอคิว"], cooking: ["amber", "กำลังทำ"], done: ["jade", "เสิร์ฟแล้ว"], cancelled: ["chili", "ยกเลิก"] } as const;
const CASH = "#b8862c";
const TRANSFER = "#3a8bd6";

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const sessionId = Number(id);
  const { data, reload, error } = useLive("admin.session", { sessionId }, { push: true });
  const router = useRouter();
  const toast = useToast();
  const now = useNow(30_000);
  const [cancelItem, setCancelItem] = useState<Item | null>(null);
  const [blockDevice, setBlockDevice] = useState<string | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);

  const orders = useMemo(() => {
    const m = new Map<number, Item[]>();
    data?.items.forEach((i) => m.set(i.orderId, [...(m.get(i.orderId) ?? []), i]));
    return [...m.entries()].reverse();
  }, [data]);

  if (error && !data) return <Empty title="ไม่พบรอบโต๊ะ">{error.message}</Empty>;
  if (!data) return <FullLoader />;
  const s = data.session;
  const open = s.status === "open";
  const kname = new Map(data.kitchens.map((k) => [k.id, k.name]));
  const customerToken = data.qrMode === "per_session" ? s.qrToken : data.table.qrToken;

  return (
    <div>
      <PageHeader
        back={
          <Link href="/admin" className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted hover:text-cream">
            <ArrowLeft className="size-4" /> หน้าร้าน
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            {data.table.name}
            {!open ? <Pill tone="jade">ปิดบิลแล้ว</Pill> : s.idle ? <Pill tone="chili">ค้างนาน</Pill> : null}
          </span>
        }
        sub={
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5" /> เปิด {clock(s.openedAt)} · {timeAgo(s.openedAt, now)}
          </span>
        }
        actions={
          open ? (
            <>
              {customerToken ? (
                <Button variant="outline" size="sm" onClick={() => setQrOpen(true)}>
                  <QrCode className="size-4" /> QR
                </Button>
              ) : null}
              {s.idle ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await rpc("admin.touchSession", { sessionId });
                    toast.ok("ต่อเวลาสั่งแล้ว");
                    void reload();
                  }}
                >
                  <TimerReset className="size-4" /> ต่อเวลา
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => setMoveOpen(true)}>
                <ArrowRightLeft className="size-4" /> ย้ายโต๊ะ
              </Button>
              {data.outstanding === 0 ? (
                <Button variant="quiet" size="sm" onClick={() => setCloseOpen(true)}>
                  ปิดโต๊ะ
                </Button>
              ) : null}
            </>
          ) : null
        }
      />

      <Summary data={data} />

      <div className="grid gap-6 px-4 pb-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="min-w-0 space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-3xl border border-line bg-ink-900/60">
              <Empty icon={<ReceiptText className="size-6" />} title="ยังไม่มีรายการ">
                รอลูกค้าสั่งจาก QR
              </Empty>
            </div>
          ) : (
            orders.map(([orderId, items]) => {
              const first = items[0];
              const blocked = items.some((i) => i.blocked);
              return (
                <div key={orderId} className="overflow-hidden rounded-3xl border border-line bg-ink-900/70">
                  <div className="flex items-center gap-2 border-b border-line bg-ink-850/60 px-5 py-2.5 text-xs text-muted">
                    <Clock3 className="size-3.5 text-brass" />
                    <span className="tabular-nums text-cream-2">{clock(first.createdAt)}</span>
                    <span>·</span>
                    <span>ออเดอร์ #{orderId}</span>
                    <span className="ml-auto" />
                    {blocked ? (
                      <Pill tone="chili">
                        <ShieldBan className="size-3" /> เครื่องนี้ถูกบล็อก
                      </Pill>
                    ) : first.deviceId ? (
                      <button onClick={() => setBlockDevice(first.deviceId)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-muted transition hover:bg-chili/10 hover:text-[#f08a73]">
                        <ShieldBan className="size-3.5" /> บล็อกเครื่อง
                      </button>
                    ) : null}
                  </div>
                  <ul className="divide-y divide-line">
                    {items.map((i) => {
                      const [tone, label] = STATUS_TONE[i.status];
                      const cancelled = i.status === "cancelled";
                      return (
                        <li key={i.id} className={cn("flex items-start gap-3.5 px-4 py-3.5 sm:px-5", cancelled && "opacity-50")}>
                          <span className="relative shrink-0">
                            <DishArt src={i.imageUrl} name={i.name} category="" className="size-14" rounded="rounded-2xl" />
                            <span className="absolute -right-1.5 -bottom-1.5 grid min-w-6 place-items-center rounded-full bg-brass px-1.5 text-sm leading-6 font-bold text-ink-950 ring-[3px] ring-ink-900 tabular-nums">
                              {i.qty}
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className={cn("font-medium", cancelled && "line-through")}>{i.name}</div>
                            {i.options.length ? <div className="text-sm text-cream-2">{i.options.map((o) => (o.count > 1 ? `${o.choice}×${o.count}` : o.choice)).join(" · ")}</div> : null}
                            {i.note ? <div className="text-sm text-brass">“{i.note}”</div> : null}
                            {cancelled && i.cancelReason ? <div className="text-xs text-chili">ยกเลิก: {i.cancelReason}</div> : null}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <Pill tone={tone}>{label}</Pill>
                              <span className="text-xs text-muted">{kname.get(i.kitchenId)}</span>
                              {i.paidQty > 0 ? <Pill tone="brass">จ่ายแล้ว {i.paidQty === i.qty ? "" : `${i.paidQty}/${i.qty}`}</Pill> : null}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <Baht value={i.qty * i.unitPrice} className="text-cream" />
                            {open && !cancelled && i.paidQty === 0 ? (
                              <IconButton label="ยกเลิกรายการ" className="size-8" onClick={() => setCancelItem(i)}>
                                <X className="size-4" />
                              </IconButton>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })
          )}
        </section>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          {open ? <BillPanel data={data} onPaid={(closed) => (closed ? router.push("/admin") : reload())} /> : null}
          <Payments data={data} reload={reload} />
        </aside>
      </div>

      <ConfirmDialog
        open={!!cancelItem}
        title={`ยกเลิก ${cancelItem?.name ?? ""}`}
        tone="danger"
        reasonLabel="เหตุผล"
        confirmLabel="ยกเลิกรายการ"
        onClose={() => setCancelItem(null)}
        onConfirm={async ({ reason }) => {
          await rpc("admin.cancelItem", { orderItemId: cancelItem!.id, reason });
          toast.ok("ยกเลิกแล้ว");
          void reload();
        }}
      />
      <ConfirmDialog
        open={!!blockDevice}
        title="บล็อกเครื่องนี้"
        body="เครื่องนี้จะสั่งอาหารไม่ได้อีก ถ้ากลับมาสแกนจะแจ้งเตือนที่หน้าร้าน"
        tone="danger"
        reasonLabel="เหตุผล"
        noteLabel="บันทึกเพิ่มเติม"
        confirmLabel="บล็อก"
        onClose={() => setBlockDevice(null)}
        onConfirm={async ({ reason, note }) => {
          await rpc("admin.blockDevice", { deviceId: blockDevice!, reason, note, tableId: data.table.id });
          toast.ok("บล็อกเครื่องแล้ว");
          void reload();
        }}
      />
      <ConfirmDialog
        open={closeOpen}
        title={`ปิด${data.table.name}`}
        body="ไม่มียอดค้าง ปิดโต๊ะได้เลย"
        confirmLabel="ปิดโต๊ะ"
        onClose={() => setCloseOpen(false)}
        onConfirm={async () => {
          await rpc("admin.closeSession", { sessionId });
          toast.ok("ปิดโต๊ะแล้ว");
          router.push("/admin");
        }}
      />
      <Sheet open={moveOpen} onClose={() => setMoveOpen(false)} title="ย้ายไปโต๊ะ">
        <div className="grid grid-cols-3 gap-2 px-5 pb-6">
          {data.freeTables.length === 0 ? <p className="col-span-3 py-6 text-center text-muted">ไม่มีโต๊ะว่าง</p> : null}
          {data.freeTables.map((t) => (
            <Button
              key={t.id}
              variant="outline"
              className="h-14 font-display text-lg"
              onClick={async () => {
                try {
                  await rpc("admin.moveSession", { sessionId, toTableId: t.id });
                  toast.ok(`ย้ายไป${t.name}แล้ว${data.qrMode === "fixed" ? " · ให้ลูกค้าสแกน QR โต๊ะใหม่" : ""}`);
                  setMoveOpen(false);
                  void reload();
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              {t.name}
            </Button>
          ))}
        </div>
      </Sheet>
      <Sheet open={qrOpen} onClose={() => setQrOpen(false)} title={`QR ${data.table.name}`}>
        {customerToken ? (
          <div className="flex flex-col items-center gap-3 px-6 pb-8">
            <QrImage value={tableUrl(customerToken)} className="w-full max-w-xs" />
            <p className="text-sm text-cream-2">ลูกค้าสแกนเพื่อสั่งอาหาร</p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

function quickCash(total: number) {
  const baht = Math.ceil(total / 100);
  const opts = new Set<number>([baht]);
  for (const step of [20, 100, 500, 1000]) opts.add(Math.ceil(baht / step) * step);
  return [...opts].filter((v) => v >= baht).sort((a, b) => a - b).slice(0, 4);
}

function BillPanel({ data, onPaid }: { data: Detail; onPaid: (closed: boolean) => void }) {
  const toast = useToast();
  const unpaid = data.items.filter((i) => i.status !== "cancelled" && i.qty - i.paidQty > 0);
  const [pick, setPick] = useState<Record<number, number>>({});
  const [method, setMethod] = useState<"cash" | "transfer">("cash");
  const [cash, setCash] = useState("");
  const [busy, setBusy] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [payload, setPayload] = useState<string | null>(null);
  const [slip, setSlip] = useState<{ preview: string; url: string | null; qr: string | null; reading: boolean } | null>(null);
  const [manualOk, setManualOk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // `pick` holds only what the cashier changed; anything untouched defaults to "pay all of it"
  const qtyOf = (i: Item) => Math.min(pick[i.id] ?? i.qty - i.paidQty, i.qty - i.paidQty);
  const lines = unpaid.filter((i) => qtyOf(i) > 0).map((i) => ({ orderItemId: i.id, qty: qtyOf(i) }));
  const total = unpaid.reduce((a, i) => a + qtyOf(i) * i.unitPrice, 0);
  const allOn = unpaid.every((i) => qtyOf(i) === i.qty - i.paidQty);
  const received = Math.round(Number(cash || 0) * 100);
  const change = received - total;

  const reset = () => {
    setSlip(null);
    setManualOk(false);
    setCash("");
  };

  const onSlip = async (f: File) => {
    const preview = URL.createObjectURL(f);
    setSlip({ preview, url: null, qr: null, reading: true });
    setManualOk(false);
    const [qr, url] = await Promise.all([readSlipQr(f).catch(() => null), uploadImage(f, "slip").catch((e: Error) => (toast.error(e.message), null))]);
    setSlip({ preview, url, qr, reading: false });
  };

  const pay = async () => {
    setBusy(true);
    try {
      const r = await rpc("admin.pay", {
        sessionId: data.session.id,
        method,
        lines,
        ...(method === "cash" ? { cashReceived: received } : { slipUrl: slip?.url ?? undefined, slipPayload: slip?.qr ?? undefined, confirmUnverified: manualOk }),
      });
      toast.ok(r.closed ? "ชำระครบ · ปิดบิลแล้ว" : `รับเงิน ฿${formatBaht(r.amount)}${r.change ? ` · ทอน ฿${formatBaht(r.change)}` : ""}`);
      reset();
      setQrOpen(false);
      setPick({});
      onPaid(r.closed);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!unpaid.length) {
    return (
      <div className="mb-4 rounded-3xl border border-line bg-ink-900/70 p-6 text-center">
        <CircleCheck className="mx-auto size-8 text-jade" strokeWidth={1.4} />
        <p className="mt-2 font-display text-lg">ไม่มียอดค้าง</p>
      </div>
    );
  }

  const canPay =
    lines.length > 0 &&
    !busy &&
    (method === "cash" ? received >= total : !!slip?.url && !slip.reading && (!!slip.qr || manualOk));

  return (
    <div className="mb-4 overflow-hidden rounded-3xl border border-brass/25 bg-ink-900">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div className="font-display text-xl">เช็คบิล</div>
        <button
          className="text-sm text-brass hover:text-brass-hi"
          onClick={() => setPick(Object.fromEntries(unpaid.map((i) => [i.id, allOn ? 0 : i.qty - i.paidQty])))}
        >
          {allOn ? "ไม่เลือกเลย" : "เลือกทั้งหมด"}
        </button>
      </div>
      <ul className="max-h-[38vh] divide-y divide-line overflow-y-auto">
        {unpaid.map((i) => {
          const left = i.qty - i.paidQty;
          const n = qtyOf(i);
          return (
            <li key={i.id} className={cn("flex items-center gap-3 px-5 py-3 transition", !n && "opacity-50")}>
              <Checkbox checked={n > 0} onChange={(v) => setPick((p) => ({ ...p, [i.id]: v ? left : 0 }))} label={i.name} />
              <DishArt src={i.imageUrl} name={i.name} category="" className="size-10 shrink-0" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px]">{i.name}</div>
                {i.options.length ? <div className="truncate text-xs text-muted">{i.options.map((o) => o.choice).join(" · ")}</div> : null}
              </div>
              {left > 1 ? <Stepper size="sm" value={n} min={0} max={left} onChange={(v) => setPick((p) => ({ ...p, [i.id]: v }))} /> : null}
              <Baht value={n * i.unitPrice} className={cn("w-16 text-right", n ? "text-cream" : "text-muted")} />
            </li>
          );
        })}
      </ul>
      <div className="space-y-4 border-t border-line-strong px-5 py-4">
        <div className="flex items-baseline justify-between">
          <span className="text-cream-2">{allOn ? "ยอดทั้งหมด" : "ยอดที่เลือก"}</span>
          <Baht value={total} className="font-display text-3xl text-brass-hi" />
        </div>
        <Segmented
          className="w-full"
          value={method}
          onChange={(m) => {
            setMethod(m);
            reset();
          }}
          options={[
            { value: "cash", label: <span className="flex items-center justify-center gap-2"><Banknote className="size-4" />เงินสด</span> },
            { value: "transfer", label: <span className="flex items-center justify-center gap-2"><Landmark className="size-4" />โอน</span> },
          ]}
        />

        {method === "cash" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {quickCash(total).map((v) => (
                <button key={v} onClick={() => setCash(String(v))} className={cn("h-10 rounded-xl border px-3.5 text-sm tabular-nums", Number(cash) === v ? "border-brass bg-brass/15 text-brass-hi" : "border-line-strong text-cream-2")}>
                  {v === Math.ceil(total / 100) ? "พอดี" : `฿${v.toLocaleString()}`}
                </button>
              ))}
            </div>
            <Input inputMode="decimal" placeholder="รับเงินมา (บาท)" value={cash} onChange={(e) => setCash(e.target.value.replace(/[^0-9.]/g, ""))} className="h-12 text-lg" />
            {cash && received >= total ? (
              <div className="flex items-baseline justify-between rounded-2xl bg-jade/10 px-4 py-3">
                <span className="text-jade">เงินทอน</span>
                <Baht value={change} className="font-display text-2xl text-jade" />
              </div>
            ) : cash ? (
              <p className="text-sm text-chili">รับเงินไม่พอ</p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <Button
              variant="outline"
              className="w-full"
              disabled={!lines.length}
              onClick={async () => {
                try {
                  const r = await rpc("admin.promptpay", { amount: total });
                  setPayload(r.payload);
                  setQrOpen(true);
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              <QrCode className="size-4" /> แสดง QR พร้อมเพย์
            </Button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && void onSlip(e.target.files[0])} />
            {slip ? (
              <div className="flex gap-3 rounded-2xl border border-line p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slip.preview} alt="สลิป" className="h-24 w-16 rounded-lg object-cover" />
                <div className="flex min-w-0 flex-1 flex-col justify-between text-sm">
                  {slip.reading ? (
                    <span className="flex items-center gap-2 text-cream-2">
                      <Spinner className="size-4" /> กำลังอ่านสลิป
                    </span>
                  ) : slip.qr ? (
                    <span className="flex items-center gap-1.5 text-jade">
                      <CircleCheck className="size-4" /> พบ QR บนสลิป · ตรวจซ้ำแล้ว
                    </span>
                  ) : (
                    <label className="flex items-start gap-2 text-amber">
                      <Checkbox checked={manualOk} onChange={setManualOk} />
                      <span>อ่าน QR ไม่ได้ · ตรวจยอดในแอปธนาคารแล้ว</span>
                    </label>
                  )}
                  {!slip.reading && !slip.url ? <span className="text-chili">อัปโหลดไม่สำเร็จ</span> : null}
                  <button className="self-start text-xs text-muted underline" onClick={() => fileRef.current?.click()}>
                    ถ่ายใหม่
                  </button>
                </div>
              </div>
            ) : (
              <Button variant="quiet" className="w-full" onClick={() => fileRef.current?.click()}>
                <Camera className="size-4" /> ถ่ายรูปสลิป
              </Button>
            )}
          </div>
        )}

        <Button size="lg" className="w-full" disabled={!canPay} loading={busy} onClick={pay}>
          {method === "cash" ? "รับเงินสด" : "ยืนยันรับโอน"} <Baht value={total} />
        </Button>
      </div>

      <Sheet open={qrOpen} onClose={() => setQrOpen(false)}>
        {payload ? (
          <div className="flex flex-col items-center gap-4 px-6 pt-6 pb-8 text-center">
            <div className="rounded-xl bg-[#113566] px-4 py-1.5 text-sm font-semibold tracking-wider text-white">PromptPay</div>
            <QrImage value={payload} dark="#0b1f3a" light="#ffffff" className="w-full max-w-[320px] p-2" />
            <div>
              <Baht value={total} className="font-display text-4xl text-brass-hi" />
              {data.promptpayName ? <div className="mt-1 text-cream-2">{data.promptpayName}</div> : null}
            </div>
            <Button
              variant="quiet"
              onClick={() => {
                setQrOpen(false);
                fileRef.current?.click();
              }}
            >
              <Camera className="size-4" /> ลูกค้าโอนแล้ว · ถ่ายสลิป
            </Button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

function Payments({ data, reload }: { data: Detail; reload: () => Promise<unknown> }) {
  const [voiding, setVoiding] = useState<number | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const toast = useToast();
  if (!data.payments.length) return null;
  return (
    <div className="rounded-3xl border border-line bg-ink-900/70">
      <div className="border-b border-line px-5 py-3 text-sm text-cream-2">การชำระ</div>
      <ul className="divide-y divide-line">
        {data.payments.map((p) => (
          <li key={p.id} className={cn("flex items-center gap-3 px-5 py-3", p.voidedAt && "opacity-45")}>
            <span className="grid size-9 place-items-center rounded-full" style={{ background: `${p.method === "cash" ? CASH : TRANSFER}26`, color: p.method === "cash" ? CASH : TRANSFER }}>
              {p.method === "cash" ? <Banknote className="size-4" /> : <Landmark className="size-4" />}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <div className={cn(p.voidedAt && "line-through")}>
                {p.method === "cash" ? "เงินสด" : "โอน"}
                {p.method === "cash" && p.changeGiven ? <span className="text-muted"> · ทอน ฿{formatBaht(p.changeGiven)}</span> : null}
                {p.method === "transfer" && !p.slipVerified ? <span className="text-amber"> · ตรวจเอง</span> : null}
              </div>
              <div className="text-xs text-muted">
                {clock(p.createdAt)} · {p.receivedBy}
                {p.voidedAt ? ` · ยกเลิก: ${p.voidReason}` : ""}
              </div>
            </div>
            <button onClick={() => setDetail(p.id)} className="rounded-full border border-line-strong px-2.5 py-1 text-xs text-brass transition hover:border-brass">
              {p.slipUrl ? "ดูสลิป" : "รายละเอียด"}
            </button>
            <Baht value={p.amount} className="font-medium" />
            {!p.voidedAt ? (
              <IconButton label="ยกเลิกการชำระ" className="size-8" onClick={() => setVoiding(p.id)}>
                <Undo2 className="size-4" />
              </IconButton>
            ) : null}
          </li>
        ))}
      </ul>
      <PaymentDetailSheet paymentId={detail} onClose={() => setDetail(null)} />
      <ConfirmDialog
        open={voiding !== null}
        title="ยกเลิกการชำระ"
        body="รายการจะกลับเป็นค้างชำระ"
        tone="danger"
        reasonLabel="เหตุผล"
        confirmLabel="ยกเลิกการชำระ"
        onClose={() => setVoiding(null)}
        onConfirm={async ({ reason }) => {
          await rpc("admin.voidPayment", { paymentId: voiding!, reason });
          toast.ok("ยกเลิกการชำระแล้ว");
          void reload();
        }}
      />
    </div>
  );
}

function Summary({ data }: { data: Detail }) {
  const live = data.items.filter((i) => i.status !== "cancelled");
  const total = live.reduce((a, i) => a + i.qty * i.unitPrice, 0);
  const paid = data.payments.filter((p) => !p.voidedAt).reduce((a, p) => a + p.amount, 0);
  const dishes = live.reduce((a, i) => a + i.qty, 0);
  const served = live.filter((i) => i.status === "done").reduce((a, i) => a + i.qty, 0);
  const open = data.session.status === "open";
  const color = !open ? "#74b08c" : data.session.idle ? "#d4573f" : live.some((i) => i.status === "new") ? "#e4c48d" : live.some((i) => i.status === "cooking") ? "#e0a247" : dishes ? "#74b08c" : "#6aa7d8";
  const cells = [
    { label: "สั่งไปแล้ว", value: <Baht value={total} />, color: "#cdbfa9" },
    { label: "ชำระแล้ว", value: <Baht value={paid} />, color: "#74b08c" },
    { label: "ค้างชำระ", value: <Baht value={data.outstanding} />, color: "#e4c48d" },
  ];
  return (
    <div className="mb-5 grid grid-cols-3 gap-2.5 px-4 sm:px-8 lg:grid-cols-[auto_1fr_1fr_1fr] lg:gap-3">
      <div
        className="col-span-3 flex items-center gap-4 rounded-[22px] border p-4 lg:col-span-1 lg:pr-6"
        style={{ borderColor: `${color}66`, backgroundImage: `radial-gradient(120% 100% at 0% 0%, ${color}22, transparent 60%)` }}
      >
        <TableArt color={color} busy className="h-14 w-auto shrink-0" />
        <div>
          <div className="text-xs text-muted">เสิร์ฟแล้ว</div>
          <div className="font-display text-2xl text-cream tabular-nums">
            {served}
            <span className="text-base text-muted">/{dishes} จาน</span>
          </div>
          <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-ink-800">
            <div className="h-full rounded-full" style={{ width: `${dishes ? (served / dishes) * 100 : 0}%`, background: "#74b08c" }} />
          </div>
        </div>
      </div>
      {cells.map((c) => (
        <div key={c.label} className="rounded-[22px] border border-line bg-ink-900/80 p-3 sm:p-4" style={{ backgroundImage: `radial-gradient(120% 100% at 100% 0%, ${c.color}1c, transparent 60%)` }}>
          <div className="flex items-center gap-1.5 text-xs text-cream-2 sm:text-sm">
            <span className="size-2 rounded-full" style={{ background: c.color }} />
            {c.label}
          </div>
          <div className="truncate font-display text-xl text-cream tabular-nums sm:text-3xl">{c.value}</div>
        </div>
      ))}
    </div>
  );
}
