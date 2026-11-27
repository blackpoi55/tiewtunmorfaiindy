"use client";
import { BellRing, Check, ChefHat, CircleCheck, History, LayoutGrid, LogOut, PackageX, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Monogram } from "@/components/brand";
import { Button, Empty, FullLoader, IconButton, Segmented, Sheet, Switch, cn, clock, timeAgo, useNow, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";

type Board = RpcOut<"kitchen.board">;
type Ticket = Board["tickets"][number];

function chime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = (chime as unknown as { ctx?: AudioContext }).ctx ?? new AC();
    (chime as unknown as { ctx?: AudioContext }).ctx = ctx;
    void ctx.resume();
    const t0 = ctx.currentTime;
    [880, 1318.5, 1760].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + i * 0.16);
      g.gain.linearRampToValueAtTime(0.35, t0 + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + i * 0.16);
      o.stop(t0 + i * 0.16 + 0.65);
    });
  } catch {
    /* audio unavailable */
  }
}

export default function KitchenPage() {
  const { data, reload } = useLive("kitchen.board", undefined);
  const [started, setStarted] = useState(false);
  const [sound, setSound] = useState(true);
  const [tab, setTab] = useState<"active" | "done">("active");
  const [filter, setFilter] = useState<number | "all">("all");
  const [stockOpen, setStockOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const now = useNow(15_000);
  const toast = useToast();

  // wake lock keeps the tablet screen on
  useEffect(() => {
    if (!started) return;
    let lock: { release: () => Promise<void> } | null = null;
    const req = async () => {
      try {
        lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
      } catch {
        /* not supported */
      }
    };
    void req();
    const onVis = () => !document.hidden && void req();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
    };
  }, [started]);

  // chime when a new ticket shows up
  useEffect(() => {
    if (!data) return;
    const activeKeys = data.tickets.filter((t) => t.items.some((i) => i.status === "new")).map((t) => t.key);
    if (seen.current === null) {
      seen.current = new Set(activeKeys);
      return;
    }
    const added = activeKeys.filter((k) => !seen.current!.has(k));
    activeKeys.forEach((k) => seen.current!.add(k));
    if (added.length) {
      if (sound && started) chime();
      setFresh((f) => new Set([...f, ...added]));
      setTimeout(() => setFresh((f) => new Set([...f].filter((k) => !added.includes(k)))), 8000);
    }
  }, [data, sound, started]);

  const kitchens = data?.kitchens ?? [];
  const kname = useMemo(() => new Map(kitchens.map((k) => [k.id, k.name])), [kitchens]);
  const late = useMemo(() => new Map(kitchens.map((k) => [k.id, k.lateMinutes])), [kitchens]);

  const tickets = (data?.tickets ?? []).filter((t) => filter === "all" || t.kitchenId === filter);
  const active = tickets.filter((t) => t.items.some((i) => i.status === "new" || i.status === "cooking")).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = tickets.filter((t) => t.items.every((i) => i.status === "done" || i.status === "cancelled")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const setStatus = async (itemIds: number[], status: "new" | "cooking" | "done") => {
    try {
      await rpc("kitchen.setStatus", { itemIds, status });
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (!data) return <FullLoader />;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-ink-950/90 backdrop-blur-md">
        <div className="flex h-16 items-center gap-3 px-4">
          <Monogram size={34} />
          <div className="min-w-0">
            <div className="font-display text-lg leading-tight">ครัว</div>
            <div className="truncate text-xs text-muted">{filter === "all" ? kitchens.map((k) => k.name).join(" · ") || "ยังไม่ได้ผูกครัว" : kname.get(filter)}</div>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "active", label: <span className="flex items-center gap-1.5"><ChefHat className="size-4" />ต้องทำ <b className="tabular-nums">{active.length}</b></span> },
                { value: "done", label: <span className="flex items-center gap-1.5"><History className="size-4" /><span className="hidden sm:inline">เสร็จแล้ว</span></span> },
              ]}
            />
            <IconButton label="ของหมด" onClick={() => setStockOpen(true)}>
              <PackageX className="size-5" />
            </IconButton>
            <IconButton label={sound ? "ปิดเสียง" : "เปิดเสียง"} onClick={() => setSound((s) => !s)}>
              {sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5 text-chili" />}
            </IconButton>
            <IconButton
              label="ออกจากระบบ"
              onClick={async () => {
                await rpc("auth.logout");
                window.location.href = "/login";
              }}
            >
              <LogOut className="size-5" />
            </IconButton>
          </div>
        </div>
        {kitchens.length > 1 ? (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
            {[{ id: "all" as const, name: "ทุกครัว" }, ...kitchens].map((k) => (
              <button
                key={k.id}
                onClick={() => setFilter(k.id)}
                className={cn("h-9 shrink-0 rounded-full border px-4 text-sm", filter === k.id ? "border-brass/60 bg-brass/15 text-brass-hi" : "border-line text-cream-2")}
              >
                {k.name}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <main className="p-4">
        {tab === "active" ? (
          active.length ? (
            <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4">
              {active.map((t) => (
                <TicketCard
                  key={t.key}
                  t={t}
                  now={now}
                  fresh={fresh.has(t.key)}
                  lateMin={late.get(t.kitchenId) ?? 15}
                  kitchenName={kitchens.length > 1 && filter === "all" ? kname.get(t.kitchenId) : undefined}
                  onStatus={setStatus}
                />
              ))}
            </div>
          ) : (
            <Empty icon={<LayoutGrid className="size-6" />} title="ไม่มีออเดอร์ค้าง">
              ออเดอร์ใหม่จะเด้งขึ้นที่นี่
            </Empty>
          )
        ) : done.length ? (
          <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4">
            {done.map((t) => (
              <TicketCard key={t.key} t={t} now={now} lateMin={999} done onStatus={setStatus} kitchenName={kitchens.length > 1 ? kname.get(t.kitchenId) : undefined} />
            ))}
          </div>
        ) : (
          <Empty icon={<History className="size-6" />} title="ยังไม่มีรายการที่เสร็จ" />
        )}
      </main>

      {!started ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink-950/95 px-6 backdrop-blur">
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="grid size-20 place-items-center rounded-full border border-brass/30 bg-ink-900 text-brass">
              <BellRing className="size-9" strokeWidth={1.3} />
            </div>
            <div>
              <div className="font-display text-3xl">พร้อมรับออเดอร์</div>
              <div className="mt-2 text-cream-2">{kitchens.map((k) => k.name).join(" · ") || "บัญชีนี้ยังไม่ได้ผูกครัว"}</div>
            </div>
            <Button
              size="lg"
              className="min-w-56"
              onClick={() => {
                chime();
                setStarted(true);
              }}
            >
              เริ่มรับออเดอร์
            </Button>
          </div>
        </div>
      ) : null}

      <StockSheet open={stockOpen} onClose={() => setStockOpen(false)} />
    </div>
  );
}

function TicketCard({
  t,
  now,
  lateMin,
  fresh,
  done,
  kitchenName,
  onStatus,
}: {
  t: Ticket;
  now: number;
  lateMin: number;
  fresh?: boolean;
  done?: boolean;
  kitchenName?: string;
  onStatus: (ids: number[], s: "new" | "cooking" | "done") => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const ageMin = (now - new Date(t.createdAt).getTime()) / 60000;
  const isLate = !done && ageMin > lateMin;
  const pending = t.items.filter((i) => i.status === "new" || i.status === "cooking");
  const hasNew = t.items.some((i) => i.status === "new");
  const run = async (ids: number[], s: "new" | "cooking" | "done") => {
    setBusy(true);
    await onStatus(ids, s);
    setBusy(false);
  };

  return (
    <div
      className={cn(
        "mb-4 break-inside-avoid overflow-hidden rounded-[24px] border bg-ink-900 transition",
        isLate ? "border-chili/60" : hasNew ? "border-brass/50" : "border-line",
        fresh && "animate-pulse-ring",
        done && "opacity-75",
      )}
    >
      <div className={cn("flex items-start justify-between gap-3 px-5 pt-4 pb-3", hasNew && !done && "bg-brass/[0.07]")}>
        <div>
          <div className="font-display text-[28px] leading-none text-cream">{t.tableName}</div>
          {kitchenName ? <div className="mt-1.5 text-xs text-muted">{kitchenName}</div> : null}
        </div>
        <div className="text-right">
          <div className={cn("text-sm font-semibold tabular-nums", isLate ? "text-[#f08a73]" : "text-cream-2")}>{timeAgo(t.createdAt, now)}</div>
          <div className="text-xs text-muted tabular-nums">{clock(t.createdAt)}</div>
        </div>
      </div>
      <ul className="divide-y divide-line px-2">
        {t.items.map((i) => {
          const finished = i.status === "done";
          const cancelled = i.status === "cancelled";
          return (
            <li key={i.id}>
              <button
                disabled={cancelled || busy}
                onClick={() => run([i.id], finished ? "cooking" : "done")}
                className={cn("flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-ink-800", (finished || cancelled) && "opacity-45")}
              >
                <span className="min-w-9 font-display text-2xl leading-none text-brass tabular-nums">{i.qty}×</span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-lg leading-snug font-medium", (finished || cancelled) && "line-through")}>{i.name}</span>
                  {i.options.length ? (
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {i.options.map((o, k) => (
                        <span key={k} className="rounded-lg bg-ink-800 px-2 py-0.5 text-[15px] text-cream-2">
                          {o.choice}
                          {o.count > 1 ? ` ×${o.count}` : ""}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {i.note ? <span className="mt-1.5 block rounded-lg border border-brass/30 bg-brass/10 px-2.5 py-1 text-[15px] text-brass-hi">{i.note}</span> : null}
                  {cancelled ? <span className="mt-1 block text-xs text-chili">ยกเลิก</span> : null}
                </span>
                <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border", finished ? "border-jade bg-jade text-ink-950" : i.status === "cooking" ? "border-amber/70 text-amber" : "border-line-strong")}>
                  {finished ? <Check className="size-4" strokeWidth={3} /> : i.status === "cooking" ? <ChefHat className="size-3.5" /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex gap-2 p-3">
        {done ? (
          <Button variant="outline" className="flex-1" loading={busy} onClick={() => run(t.items.filter((i) => i.status === "done").map((i) => i.id), "cooking")}>
            <RotateCcw className="size-4" /> ย้อนกลับ
          </Button>
        ) : (
          <>
            {hasNew ? (
              <Button variant="quiet" className="flex-1" loading={busy} onClick={() => run(t.items.filter((i) => i.status === "new").map((i) => i.id), "cooking")}>
                <ChefHat className="size-4" /> รับ
              </Button>
            ) : null}
            <Button className="flex-1" loading={busy} onClick={() => run(pending.map((i) => i.id), "done")}>
              <CircleCheck className="size-4" /> เสร็จทั้งใบ
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function StockSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [data, setData] = useState<RpcOut<"kitchen.stock"> | null>(null);
  const toast = useToast();
  const load = async () => setData(await rpc("kitchen.stock"));
  useEffect(() => {
    if (open) void load().catch((e) => toast.error((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const groupsByCat = useMemo(() => {
    const m = new Map<string, NonNullable<typeof data>["items"]>();
    data?.items.forEach((i) => m.set(i.category, [...(m.get(i.category) ?? []), i]));
    return m;
  }, [data]);

  return (
    <Sheet open={open} onClose={onClose} title="ของหมด" wide>
      {!data ? (
        <FullLoader />
      ) : (
        <div className="space-y-6 px-5 pb-8">
          {data.groups.length ? (
            <section>
              <h3 className="mb-2 text-xs tracking-[0.2em] text-brass">ตัวเลือก</h3>
              <div className="space-y-4">
                {data.groups.map((g) => (
                  <div key={g.id}>
                    <div className="mb-2 text-sm text-cream-2">{g.name}</div>
                    <div className="flex flex-wrap gap-2">
                      {g.choices.map((c) => (
                        <button
                          key={c.id}
                          onClick={async () => {
                            try {
                              await rpc("kitchen.setChoiceStock", { choiceId: c.id, soldOut: !c.isSoldOut });
                              await load();
                            } catch (e) {
                              toast.error((e as Error).message);
                            }
                          }}
                          className={cn(
                            "h-10 rounded-full border px-4 text-sm transition",
                            c.isSoldOut ? "border-chili/50 bg-chili/10 text-[#f08a73] line-through" : "border-line-strong text-cream",
                          )}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          {[...groupsByCat.entries()].map(([cat, items]) => (
            <section key={cat}>
              <h3 className="mb-2 text-xs tracking-[0.2em] text-brass">{cat}</h3>
              <div className="divide-y divide-line rounded-2xl border border-line">
                {items.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className={cn(i.status === "sold_out" && "text-muted line-through")}>{i.name}</span>
                    <div className="flex items-center gap-3">
                      <span className={cn("text-xs", i.status === "sold_out" ? "text-chili" : "text-jade")}>{i.status === "sold_out" ? "หมด" : "มี"}</span>
                      <Switch
                        checked={i.status !== "sold_out"}
                        label={i.name}
                        onChange={async (on) => {
                          try {
                            await rpc("kitchen.setItemStock", { menuItemId: i.id, soldOut: !on });
                            await load();
                          } catch (e) {
                            toast.error((e as Error).message);
                          }
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}
