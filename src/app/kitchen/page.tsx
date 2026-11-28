"use client";
import { BellPlus, BellRing, Check, ChefHat, CircleCheck, History, LogOut, PackageX, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DishArt, Monogram } from "@/components/brand";
import { Button, FullLoader, IconButton, Segmented, Sheet, Switch, cn, clock, timeAgo, useNow, useToast } from "@/components/ui";
import { playAlert, unlockAudio, vibrate, type AlertLevel } from "@/lib/alert-sound";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";

type Board = RpcOut<"kitchen.board">;
type Ticket = Board["tickets"][number];

type SoundPrefs = { level: 0 | AlertLevel; repeatSec: 0 | 20 | 40 | 60 };
const PREFS_KEY = "indy-kitchen-sound";
function loadPrefs(): SoundPrefs {
  if (typeof window === "undefined") return { level: 3, repeatSec: 20 };
  try {
    return { level: 3, repeatSec: 20, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<SoundPrefs>) };
  } catch {
    return { level: 3, repeatSec: 20 };
  }
}

export default function KitchenPage() {
  const [started, setStarted] = useState(false);
  const [prefs, setPrefs] = useState<SoundPrefs>(loadPrefs);
  const [soundOpen, setSoundOpen] = useState(false);
  const [banner, setBanner] = useState<{ tables: string[]; at: number } | null>(null);
  const [flash, setFlash] = useState(false);
  const pendingNew = useRef(0);
  const live = useRef({ started, prefs });
  useEffect(() => {
    live.current = { started, prefs };
  });
  const [tab, setTab] = useState<"active" | "done">("active");
  const [filter, setFilter] = useState<number | "all">("all");
  const [stockOpen, setStockOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  const ring = (tables: string[]) => {
    const { started: on, prefs: p } = live.current;
    if (!on) return;
    if (p.level) playAlert(p.level);
    vibrate();
    setFlash(true);
    setTimeout(() => setFlash(false), 2600);
    if (tables.length) {
      setBanner({ tables, at: Date.now() });
      setTimeout(() => setBanner((b) => (b && Date.now() - b.at >= 7900 ? null : b)), 8000);
    }
  };

  const { data, reload } = useLive("kitchen.board", undefined, {
    push: true,
    onData: (d) => {
      const newTickets = d.tickets.filter((t) => t.items.some((i) => i.status === "new"));
      pendingNew.current = newTickets.length;
      const keys = newTickets.map((t) => t.key);
      if (seen.current === null) {
        seen.current = new Set(keys);
        return;
      }
      const added = newTickets.filter((t) => !seen.current!.has(t.key));
      keys.forEach((k) => seen.current!.add(k));
      if (added.length) {
        ring([...new Set(added.map((t) => t.tableName))]);
        const addedKeys = added.map((t) => t.key);
        setFresh((f) => new Set([...f, ...addedKeys]));
        setTimeout(() => setFresh((f) => new Set([...f].filter((k) => !addedKeys.includes(k)))), 8000);
      }
    },
  });

  // keep nagging until someone taps "รับ"
  useEffect(() => {
    if (!started || !prefs.repeatSec) return;
    const t = setInterval(() => {
      if (pendingNew.current > 0) ring([]);
    }, prefs.repeatSec * 1000);
    return () => clearInterval(t);
  }, [started, prefs.repeatSec]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable */
    }
  }, [prefs]);

  const waitingNew = (data?.tickets ?? []).filter((t) => t.items.some((i) => i.status === "new")).length;
  useEffect(() => {
    document.title = waitingNew ? `🔔 (${waitingNew}) ออเดอร์ใหม่ · ครัว` : "ครัว · Indy";
  }, [waitingNew]);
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

  const kitchens = useMemo(() => data?.kitchens ?? [], [data]);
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
            <a href="/install" aria-label="ติดตั้งแอป & แจ้งเตือน" title="ติดตั้งแอป & แจ้งเตือน" className="inline-flex size-10 items-center justify-center rounded-full text-cream-2 transition hover:bg-ink-800 hover:text-cream">
              <BellPlus className="size-5" />
            </a>
            <IconButton label="ตั้งค่าเสียงเตือน" onClick={() => setSoundOpen(true)}>
              {prefs.level ? <Volume2 className="size-5" /> : <VolumeX className="size-5 text-chili" />}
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
        {tab === "active" ? <Summary tickets={active} now={now} late={late} /> : null}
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
            <CalmState title="ไม่มีออเดอร์ค้าง" text="ออเดอร์ใหม่จะเด้งขึ้นที่นี่ พร้อมเสียงเตือน" />
          )
        ) : done.length ? (
          <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4">
            {done.map((t) => (
              <TicketCard key={t.key} t={t} now={now} lateMin={999} done onStatus={setStatus} kitchenName={kitchens.length > 1 ? kname.get(t.kitchenId) : undefined} />
            ))}
          </div>
        ) : (
          <CalmState title="ยังไม่มีรายการที่เสร็จ" text="ใบที่ทำเสร็จใน 3 ชั่วโมงล่าสุดจะอยู่ที่นี่" />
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
                unlockAudio();
                if (prefs.level) playAlert(prefs.level);
                setStarted(true);
              }}
            >
              เริ่มรับออเดอร์
            </Button>
          </div>
        </div>
      ) : null}

      {flash ? <div className="pointer-events-none fixed inset-0 z-50 animate-pulse rounded-[2px] ring-[10px] ring-brass/80 ring-inset" /> : null}
      {banner ? (
        <button
          onClick={() => setBanner(null)}
          className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-xl animate-rise items-center gap-3 rounded-[22px] bg-brass px-5 py-4 text-left text-ink-950 shadow-[0_20px_50px_-10px_rgba(201,163,106,.7)]"
        >
          <span className="grid size-11 shrink-0 animate-bounce place-items-center rounded-full bg-ink-950/15">
            <BellRing className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold opacity-70">ออเดอร์ใหม่!</span>
            <span className="block truncate font-display text-2xl leading-tight">{banner.tables.join(" · ")}</span>
          </span>
          <span className="text-xs opacity-60">แตะเพื่อปิด</span>
        </button>
      ) : null}
      {started && waitingNew > 0 && !banner ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center">
          <span className="flex animate-pulse items-center gap-2 rounded-full bg-brass px-4 py-2 text-sm font-semibold text-ink-950 shadow-xl">
            <BellRing className="size-4" /> รอกดรับ {waitingNew} ใบ
          </span>
        </div>
      ) : null}

      <SoundSheet open={soundOpen} onClose={() => setSoundOpen(false)} prefs={prefs} onChange={setPrefs} />
      <StockSheet open={stockOpen} onClose={() => setStockOpen(false)} />
    </div>
  );
}

const TONE = {
  new: { color: "#e4c48d", label: "ใหม่" },
  cooking: { color: "#e0a247", label: "กำลังทำ" },
  late: { color: "#d4573f", label: "เกินเวลา" },
  done: { color: "#74b08c", label: "เสร็จแล้ว" },
} as const;

function ticketTone(t: Ticket, now: number, lateMin: number, done?: boolean): keyof typeof TONE {
  if (done) return "done";
  if ((now - new Date(t.createdAt).getTime()) / 60000 > lateMin) return "late";
  return t.items.some((i) => i.status === "new") ? "new" : "cooking";
}

function Summary({ tickets, now, late }: { tickets: Ticket[]; now: number; late: Map<number, number> }) {
  const count = { new: 0, cooking: 0, late: 0 };
  let dishes = 0;
  for (const t of tickets) {
    const tone = ticketTone(t, now, late.get(t.kitchenId) ?? 15);
    if (tone !== "done") count[tone]++;
    dishes += t.items.filter((i) => i.status === "new" || i.status === "cooking").reduce((a, i) => a + i.qty, 0);
  }
  const cells: { key: keyof typeof count; label: string }[] = [
    { key: "new", label: "ใบใหม่" },
    { key: "cooking", label: "กำลังทำ" },
    { key: "late", label: "เกินเวลา" },
  ];
  return (
    <div className="mb-4 grid grid-cols-4 gap-2 sm:gap-3">
      {cells.map((c) => (
        <div
          key={c.key}
          className={cn("rounded-2xl border p-3 sm:p-4", !count[c.key] && "opacity-50")}
          style={{ borderColor: `${TONE[c.key].color}55`, backgroundImage: `radial-gradient(120% 100% at 100% 0%, ${TONE[c.key].color}24, transparent 60%)` }}
        >
          <div className="flex items-center gap-1.5 text-xs text-cream-2 sm:text-sm">
            <span className={cn("size-2 rounded-full", c.key !== "cooking" && count[c.key] > 0 && "animate-pulse")} style={{ background: TONE[c.key].color }} />
            {c.label}
          </div>
          <div className="font-display text-3xl leading-tight tabular-nums sm:text-4xl" style={{ color: count[c.key] ? TONE[c.key].color : undefined }}>
            {count[c.key]}
          </div>
        </div>
      ))}
      <div className="rounded-2xl border border-line bg-ink-900/70 p-3 sm:p-4">
        <div className="text-xs text-cream-2 sm:text-sm">จานที่ต้องทำ</div>
        <div className="font-display text-3xl leading-tight text-cream tabular-nums sm:text-4xl">{dishes}</div>
      </div>
    </div>
  );
}

function CalmState({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/menu-art/hotpot-pork.svg" alt="" className="size-40 rounded-full opacity-80 shadow-[0_30px_60px_-30px_rgba(0,0,0,.9)]" />
      <div className="font-display text-2xl text-cream">{title}</div>
      <div className="max-w-xs text-sm text-muted">{text}</div>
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
  const tone = ticketTone(t, now, lateMin, done);
  const { color, label } = TONE[tone];
  const pending = t.items.filter((i) => i.status === "new" || i.status === "cooking");
  const hasNew = t.items.some((i) => i.status === "new");
  const finishedCount = t.items.filter((i) => i.status === "done").length;
  const liveCount = t.items.filter((i) => i.status !== "cancelled").length;
  const run = async (ids: number[], s: "new" | "cooking" | "done") => {
    setBusy(true);
    await onStatus(ids, s);
    setBusy(false);
  };

  return (
    <div
      className={cn("relative mb-4 break-inside-avoid overflow-hidden rounded-[24px] border bg-ink-900 transition", fresh && "animate-pulse-ring", done && "opacity-80")}
      style={{ borderColor: `${color}80`, backgroundImage: `radial-gradient(130% 70% at 100% 0%, ${color}24, transparent 55%)` }}
    >
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} />
      <div className="px-5 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-display text-[30px] leading-none text-cream">{t.tableName}</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: `${color}26`, color }}>
                <span className={cn("size-1.5 rounded-full", (tone === "new" || tone === "late") && "animate-pulse")} style={{ background: color }} />
                {label}
              </span>
              {kitchenName ? <span className="text-xs text-muted">{kitchenName}</span> : null}
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold tabular-nums" style={{ color: tone === "late" ? color : undefined }}>
              {timeAgo(t.createdAt, now)}
            </div>
            <div className="text-xs text-muted tabular-nums">สั่ง {clock(t.createdAt)}</div>
          </div>
        </div>
        {!done ? (
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-ink-800">
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (ageMin / lateMin) * 100)}%`, background: color }} />
          </div>
        ) : null}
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
                <span className="relative shrink-0">
                  <DishArt src={i.imageUrl} name={i.name} category="" className="size-14" rounded="rounded-2xl" />
                  <span className="absolute -right-1.5 -bottom-1.5 grid min-w-7 place-items-center rounded-full bg-brass px-1.5 font-display text-base leading-7 font-semibold text-ink-950 ring-[3px] ring-ink-900 tabular-nums">
                    {i.qty}
                  </span>
                </span>
                <span className="min-w-0 flex-1 pl-1">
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
                  {i.note ? <span className="mt-1.5 block rounded-lg border border-brass/30 bg-brass/10 px-2.5 py-1 text-[15px] text-brass-hi">✎ {i.note}</span> : null}
                  {cancelled ? <span className="mt-1 block text-xs text-chili">ยกเลิก</span> : null}
                </span>
                <span
                  className={cn(
                    "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border-2",
                    finished ? "border-jade bg-jade text-ink-950" : i.status === "cooking" ? "border-amber/80 text-amber" : "border-line-strong",
                  )}
                >
                  {finished ? <Check className="size-4" strokeWidth={3} /> : i.status === "cooking" ? <ChefHat className="size-4" /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-2 p-3">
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
              {liveCount > 1 ? (
                <span className="opacity-60 tabular-nums">
                  {finishedCount}/{liveCount}
                </span>
              ) : null}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function StockSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="ของหมด" wide>
      <StockBody />
    </Sheet>
  );
}

function StockBody() {
  const { data, reload: load } = useLive("kitchen.stock", undefined, { pollSec: 15 });
  const toast = useToast();

  const groupsByCat = useMemo(() => {
    const m = new Map<string, NonNullable<typeof data>["items"]>();
    data?.items.forEach((i) => m.set(i.category, [...(m.get(i.category) ?? []), i]));
    return m;
  }, [data]);

  return (
    <>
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
    </>
  );
}

function SoundSheet({ open, onClose, prefs, onChange }: { open: boolean; onClose: () => void; prefs: SoundPrefs; onChange: (p: SoundPrefs) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="เสียงเตือน">
      <div className="space-y-6 px-5 pb-7">
        <div>
          <div className="mb-2 text-sm text-cream-2">ความดัง</div>
          <Segmented
            className="w-full"
            value={String(prefs.level)}
            onChange={(v) => onChange({ ...prefs, level: Number(v) as SoundPrefs["level"] })}
            options={[
              { value: "0", label: "ปิด" },
              { value: "1", label: "เบา" },
              { value: "2", label: "ดัง" },
              { value: "3", label: "ดังมาก" },
            ]}
          />
        </div>
        <div>
          <div className="mb-2 text-sm text-cream-2">เตือนซ้ำจนกว่าจะกด &ldquo;รับ&rdquo;</div>
          <Segmented
            className="w-full"
            value={String(prefs.repeatSec)}
            onChange={(v) => onChange({ ...prefs, repeatSec: Number(v) as SoundPrefs["repeatSec"] })}
            options={[
              { value: "0", label: "ไม่ซ้ำ" },
              { value: "20", label: "ทุก 20 วิ" },
              { value: "40", label: "40 วิ" },
              { value: "60", label: "60 วิ" },
            ]}
          />
        </div>
        <Button
          size="lg"
          className="w-full"
          disabled={!prefs.level}
          onClick={() => {
            unlockAudio();
            if (prefs.level) playAlert(prefs.level);
            vibrate();
          }}
        >
          <Volume2 className="size-5" /> ทดสอบเสียง
        </Button>
        <p className="text-center text-xs text-muted">เปิดเสียงเครื่องให้สุด และอย่าเปิดโหมดเงียบ · ตั้งค่านี้จำแยกตามเครื่อง</p>
      </div>
    </Sheet>
  );
}
