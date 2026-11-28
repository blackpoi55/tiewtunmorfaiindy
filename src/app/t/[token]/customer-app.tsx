"use client";
import { BellRing, ChefHat, CircleCheck, Clock3, Flame, QrCode, ReceiptText, ShieldAlert, ShoppingBag, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DishArt, Wordmark } from "@/components/brand";
import { Baht, Button, Empty, FullLoader, IconButton, Input, Sheet, Stepper, cn, clock, useToast } from "@/components/ui";
import { priceItem, type PricingGroup, type Selections } from "@/lib/pricing";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";

type State = RpcOut<"customer.state">;
type Menu = NonNullable<State["menu"]>;
type Item = Menu["categories"][number]["items"][number];
type CartLine = { key: string; menuItemId: number; qty: number; note: string; selections: Selections; unitPrice: number; name: string; summary: string };

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function useCart(token: string) {
  const storeKey = `indy-cart:${token}`;
  // the cart is only rendered after the first client-side fetch, so reading storage here can't cause a hydration mismatch
  const [lines, setLines] = useState<CartLine[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem(storeKey) ?? "[]") as CartLine[];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(lines));
    } catch {
      /* storage unavailable */
    }
  }, [lines, storeKey]);
  return [lines, setLines] as const;
}

export function CustomerApp({ token }: { token: string }) {
  const [thanks, setThanks] = useState(false);
  const prevItems = useRef(0);
  const { data, error, reload } = useLive(
    "customer.state",
    { token },
    {
      firstInput: { token, initial: true },
      onData: (d) => {
        if (prevItems.current > 0 && d.items.length === 0 && (d.status === "not_open" || d.status === "expired")) setThanks(true);
        if (d.items.length > 0) setThanks(false);
        prevItems.current = d.items.length;
      },
    },
  );
  const [tab, setTab] = useState<"menu" | "orders">("menu");
  const [cart, setCart] = useCart(token);
  const [openItem, setOpenItem] = useState<Item | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const idemRef = useRef<string | null>(null);
  const toast = useToast();

  const groupsById = useMemo(() => new Map((data?.menu?.groups ?? []).map((g) => [g.id, g as PricingGroup])), [data?.menu?.groups]);
  const catOf = useMemo(() => {
    const m = new Map<number, string>();
    data?.menu?.categories.forEach((c) => c.items.forEach((i) => m.set(i.id, c.name)));
    return m;
  }, [data?.menu?.categories]);

  const cartCount = cart.reduce((a, l) => a + l.qty, 0);
  const cartTotal = cart.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const canOrder = data?.status === "ok";

  const submit = useCallback(async () => {
    if (!cart.length) return;
    setSending(true);
    idemRef.current ??= uid();
    try {
      await rpc("customer.order", {
        token,
        idempotencyKey: idemRef.current,
        items: cart.map((l) => ({ menuItemId: l.menuItemId, qty: l.qty, note: l.note, selections: l.selections })),
      });
      idemRef.current = null;
      setCart([]);
      setCartOpen(false);
      setTab("orders");
      toast.ok("ส่งเข้าครัวแล้ว");
      void reload();
    } catch (e) {
      toast.error((e as Error).message);
      void reload();
    } finally {
      setSending(false);
    }
  }, [cart, token, toast, reload, setCart]);

  const changeCart = (fn: (l: CartLine[]) => CartLine[]) => {
    idemRef.current = null;
    setCart(fn);
  };

  if (!data && error) {
    return <StatusScreen icon={<QrCode />} title="เชื่อมต่อไม่ได้" text={error.message} action={<Button variant="outline" onClick={() => reload()}>ลองอีกครั้ง</Button>} />;
  }
  if (!data) return <FullLoader />;
  if (data.status === "invalid") return <StatusScreen icon={<QrCode />} title="QR นี้ใช้ไม่ได้แล้ว" text="กรุณาแจ้งพนักงาน" />;
  if (data.status === "blocked") return <StatusScreen icon={<ShieldAlert />} title="ไม่สามารถสั่งอาหารได้" text="กรุณาติดต่อพนักงาน" />;
  if (thanks || data.status === "expired")
    return <StatusScreen icon={<CircleCheck />} title="ขอบคุณที่ใช้บริการ" text={data.status === "expired" ? "รอบนี้ปิดบิลแล้ว" : "แล้วพบกันใหม่"} />;

  const menu = data.menu!;
  const liveItems = data.items.filter((i) => i.status !== "cancelled");
  const orderedCount = liveItems.reduce((a, i) => a + i.qty, 0);

  return (
    <div className="min-h-dvh pb-28 lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-line bg-ink-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Wordmark size="sm" sub="Indy · ตลาดทับช้าง" />
          {data.table ? (
            <div className="flex items-center gap-2 rounded-full border border-brass/30 bg-brass/10 py-1.5 pr-4 pl-3">
              <span className="size-1.5 rounded-full bg-brass-hi" />
              <span className="font-display text-base text-brass-hi">{data.table.name}</span>
            </div>
          ) : null}
        </div>
      </header>

      {data.status === "not_open" || data.status === "idle" ? (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <div className="flex items-center gap-3 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
            <BellRing className="size-5 shrink-0" />
            <span>{data.status === "idle" ? "หมดเวลาสั่ง · แจ้งพนักงานเพื่อสั่งต่อ" : "แจ้งพนักงานเพื่อเปิดโต๊ะ แล้วสั่งได้เลย"}</span>
          </div>
        </div>
      ) : null}

      <div className="mx-auto max-w-6xl px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <main className="min-w-0">
          <div className="pt-6 pb-4">
            <h1 className="font-display text-[28px] leading-tight text-cream sm:text-4xl">{data.shop.name}</h1>
            <div className="ornament mt-3 text-xs tracking-[0.2em]">
              <span>{data.shop.branch}</span>
            </div>
          </div>

          <div className="sticky top-16 z-20 -mx-4 bg-ink-950/90 px-4 pt-1 pb-3 backdrop-blur-md">
            <div className="flex rounded-2xl border border-line bg-ink-900 p-1">
              {(
                [
                  ["menu", "เมนู", null],
                  ["orders", "รายการที่สั่ง", orderedCount || null],
                ] as const
              ).map(([v, label, n]) => (
                <button
                  key={v}
                  onClick={() => setTab(v)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-[15px] font-medium transition",
                    tab === v ? "bg-ink-700 text-cream" : "text-muted",
                  )}
                >
                  {label}
                  {n ? <span className="rounded-full bg-brass px-2 text-xs leading-5 font-semibold text-ink-950">{n}</span> : null}
                </button>
              ))}
            </div>
            {tab === "menu" ? <CategoryChips categories={menu.categories} /> : null}
          </div>

          {tab === "menu" ? (
            <div className="space-y-10 pt-2">
              {menu.categories.map((c) => (
                <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-40">
                  <div className="mb-4 flex min-w-0 items-baseline gap-3">
                    <h2 className="shrink-0 font-display text-2xl whitespace-nowrap text-cream">{c.name}</h2>
                    {c.subtitle ? <span className="min-w-0 truncate text-sm text-muted">{c.subtitle}</span> : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 lg:grid-cols-2">
                    {c.items.map((it) => (
                      <ItemCard
                        key={it.id}
                        item={it}
                        category={c.name}
                        inCart={cart.filter((l) => l.menuItemId === it.id).reduce((a, l) => a + l.qty, 0)}
                        hasOptions={it.groupIds.length > 0}
                        onOpen={() => setOpenItem(it)}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <OrdersView items={data.items} />
          )}
        </main>

        <aside className="hidden lg:block">
          <div className="sticky top-24 mt-6">
            <CartPanel lines={cart} total={cartTotal} canOrder={canOrder} sending={sending} onChange={changeCart} onSubmit={submit} />
          </div>
        </aside>
      </div>

      {cartCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
          <button
            onClick={() => setCartOpen(true)}
            className="mx-auto flex h-16 w-full max-w-lg animate-rise items-center gap-3 rounded-[22px] bg-brass pr-5 pl-3 text-ink-950 shadow-[0_18px_40px_-12px_rgb(201_163_106/0.6)]"
          >
            <span className="grid size-10 place-items-center rounded-2xl bg-ink-950/15 font-semibold tabular-nums">{cartCount}</span>
            <span className="flex-1 text-left text-[15px] font-semibold">ดูตะกร้า</span>
            <Baht value={cartTotal} className="font-display text-xl font-semibold" />
          </button>
        </div>
      ) : null}

      <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title="ตะกร้า">
        <div className="px-5 pb-6">
          <CartPanel bare lines={cart} total={cartTotal} canOrder={canOrder} sending={sending} onChange={changeCart} onSubmit={submit} />
        </div>
      </Sheet>

      {openItem ? (
        <ItemSheet
          item={openItem}
          category={catOf.get(openItem.id) ?? ""}
          groups={openItem.groupIds.map((g) => groupsById.get(g)!).filter(Boolean)}
          canOrder={canOrder}
          onClose={() => setOpenItem(null)}
          onAdd={(line) => {
            changeCart((c) => [...c, line]);
            setOpenItem(null);
            toast.ok(`เพิ่ม ${line.name}`);
          }}
        />
      ) : null}
    </div>
  );
}

function StatusScreen({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="grain flex min-h-dvh flex-col items-center justify-center gap-5 px-8 text-center">
      <Wordmark size="md" />
      <div className="mt-6 grid size-20 place-items-center rounded-full border border-brass/30 bg-ink-900 text-brass [&>svg]:size-9 [&>svg]:stroke-[1.3]">{icon}</div>
      <h1 className="font-display text-3xl text-cream">{title}</h1>
      <p className="text-cream-2">{text}</p>
      {action}
    </div>
  );
}

function CategoryChips({ categories }: { categories: Menu["categories"] }) {
  const [active, setActive] = useState<number | null>(categories[0]?.id ?? null);
  useEffect(() => {
    const els = categories.map((c) => document.getElementById(`cat-${c.id}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive(Number(vis.target.id.slice(4)));
      },
      { rootMargin: "-170px 0px -60% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [categories]);
  useEffect(() => {
    document.getElementById(`chip-${active}`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [active]);
  return (
    <nav className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
      {categories.map((c) => (
        <button
          key={c.id}
          id={`chip-${c.id}`}
          onClick={() => {
            setActive(c.id);
            document.getElementById(`cat-${c.id}`)?.scrollIntoView({ behavior: "smooth" });
          }}
          className={cn(
            "h-9 shrink-0 rounded-full border px-4 text-sm whitespace-nowrap transition",
            active === c.id ? "border-brass/60 bg-brass/15 text-brass-hi" : "border-line text-cream-2 hover:border-line-strong",
          )}
        >
          {c.name}
        </button>
      ))}
    </nav>
  );
}

function ItemCard({ item, category, inCart, hasOptions, onOpen }: { item: Item; category: string; inCart: number; hasOptions: boolean; onOpen: () => void }) {
  const off = !item.available;
  return (
    <button
      onClick={onOpen}
      disabled={off}
      className={cn(
        "group flex w-full gap-3.5 rounded-[22px] border border-line bg-ink-900/60 p-2.5 pr-3.5 text-left transition hover:border-brass/30 hover:bg-ink-900",
        off && "opacity-45",
      )}
    >
      <div className="relative shrink-0">
        <DishArt src={item.imageUrl} name={item.name} category={category} className="size-[88px]" />
        {inCart ? (
          <span className="absolute -top-1.5 -left-1.5 grid size-6 place-items-center rounded-full bg-brass text-xs font-bold text-ink-950 ring-4 ring-ink-950">{inCart}</span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <div className="line-clamp-2 text-[15.5px] leading-snug font-medium text-cream">{item.name}</div>
        {item.description ? <div className="mt-0.5 truncate text-xs text-muted">{item.description}</div> : null}
        <div className="mt-auto flex items-end justify-between pt-2">
          <div className="flex items-baseline gap-1.5">
            <Baht value={item.basePrice} className="font-display text-lg text-brass-hi" />
            {hasOptions ? <span className="text-[11px] text-muted">ขึ้นไป</span> : null}
          </div>
          {off ? (
            <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">หมด</span>
          ) : (
            <span className="grid size-8 place-items-center rounded-full border border-brass/40 text-brass transition group-hover:bg-brass group-hover:text-ink-950">
              <span className="text-lg leading-none">+</span>
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

function defaultSelections(groups: PricingGroup[]): Selections {
  const sel: Selections = {};
  for (const g of groups) {
    const avail = g.choices.filter((c) => !c.isSoldOut);
    if (g.minSelect === 1 && g.maxSelect === 1 && avail.length > 1 && avail[0].priceDelta === 0 && avail.slice(1).every((c) => c.priceDelta > 0)) {
      sel[g.id] = { [avail[0].id]: 1 };
    }
  }
  return sel;
}

function ItemSheet({
  item,
  category,
  groups,
  canOrder,
  onClose,
  onAdd,
}: {
  item: Item;
  category: string;
  groups: PricingGroup[];
  canOrder: boolean;
  onClose: () => void;
  onAdd: (l: CartLine) => void;
}) {
  const [sel, setSel] = useState<Selections>(() => defaultSelections(groups));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const priced = priceItem(item.basePrice, groups, sel);

  const countIn = (gid: number) => Object.values(sel[gid] ?? {}).reduce((a, n) => a + n, 0);
  const setCount = (g: PricingGroup, cid: number, n: number) =>
    setSel((s) => {
      const cur = { ...(s[g.id] ?? {}) };
      if (g.maxSelect === 1 && !g.allowRepeat) return { ...s, [g.id]: n > 0 ? { [cid]: 1 } : {} };
      cur[cid] = n;
      return { ...s, [g.id]: cur };
    });

  return (
    <Sheet open onClose={onClose}>
      <div className="relative">
        <DishArt src={item.imageUrl} name={item.name} category={category} rounded="rounded-none" className="h-52 w-full sm:h-60" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink-900 to-transparent" />
        <IconButton label="ปิด" onClick={onClose} className="absolute top-3 right-3 bg-ink-950/60 backdrop-blur">
          <X className="size-5" />
        </IconButton>
      </div>
      <div className="space-y-6 px-5 pb-4">
        <div className="-mt-6 relative">
          <div className="text-xs tracking-[0.2em] text-brass">{category}</div>
          <h3 className="mt-1 font-display text-[26px] leading-tight text-cream">{item.name}</h3>
          {item.description ? <p className="mt-1 text-sm text-muted">{item.description}</p> : null}
        </div>

        {groups.map((g) => {
          const n = countIn(g.id);
          const rule =
            g.maxSelect > 1
              ? `${n}/${g.maxSelect}${g.minSelect === 0 ? " · ไม่บังคับ" : ""}`
              : g.minSelect === 0
                ? "ไม่บังคับ"
                : "เลือก 1";
          const done = n >= g.minSelect;
          return (
            <div key={g.id}>
              <div className="mb-3 flex items-center justify-between">
                <span className="font-medium text-cream">{g.name}</span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs tabular-nums", done ? "bg-ink-800 text-muted" : "bg-amber/15 text-amber")}>{rule}</span>
              </div>
              {g.allowRepeat ? (
                <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                  {g.choices.map((c) => {
                    const v = sel[g.id]?.[c.id] ?? 0;
                    return (
                      <div key={c.id} className={cn("flex items-center justify-between gap-3 bg-ink-900 px-4 py-2", c.isSoldOut && "opacity-40")}>
                        <span className={cn("text-[15px]", c.isSoldOut && "line-through")}>
                          {c.name}
                          {c.priceDelta ? <span className="ml-2 text-sm text-brass">+{c.priceDelta / 100}</span> : null}
                        </span>
                        <Stepper size="sm" value={v} min={0} max={c.isSoldOut ? 0 : v + Math.max(0, g.maxSelect - n)} onChange={(x) => setCount(g, c.id, x)} />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {g.choices.map((c) => {
                    const on = (sel[g.id]?.[c.id] ?? 0) > 0;
                    const blocked = c.isSoldOut || (!on && g.maxSelect > 1 && n >= g.maxSelect);
                    return (
                      <button
                        key={c.id}
                        disabled={blocked}
                        onClick={() => setCount(g, c.id, on ? 0 : 1)}
                        className={cn(
                          "flex h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] transition disabled:opacity-35",
                          on ? "border-brass bg-brass/15 text-brass-hi" : "border-line-strong text-cream-2 hover:border-brass/40",
                          c.isSoldOut && "line-through",
                        )}
                      >
                        {c.name}
                        {c.priceDelta ? <span className="text-xs opacity-80">+{c.priceDelta / 100}</span> : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="หมายเหตุถึงครัว เช่น ไม่ใส่ผัก" />
      </div>
      <div className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-ink-900/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Stepper value={qty} min={1} max={20} onChange={setQty} />
        <Button
          size="lg"
          className="flex-1"
          disabled={!priced.ok || !canOrder}
          onClick={() => {
            if (!priced.ok) return;
            onAdd({
              key: uid(),
              menuItemId: item.id,
              qty,
              note: note.trim(),
              selections: sel,
              unitPrice: priced.unitPrice,
              name: item.name,
              summary: priced.snapshot.map((o) => (o.count > 1 ? `${o.choice}×${o.count}` : o.choice)).join(" · "),
            });
          }}
        >
          {!canOrder ? "ยังสั่งไม่ได้" : priced.ok ? (
            <>
              ใส่ตะกร้า <span className="opacity-50">·</span> <Baht value={priced.unitPrice * qty} />
            </>
          ) : (
            "เลือกให้ครบก่อน"
          )}
        </Button>
      </div>
    </Sheet>
  );
}

function CartPanel({
  lines,
  total,
  canOrder,
  sending,
  onChange,
  onSubmit,
  bare,
}: {
  lines: CartLine[];
  total: number;
  canOrder: boolean;
  sending: boolean;
  onChange: (fn: (l: CartLine[]) => CartLine[]) => void;
  onSubmit: () => void;
  bare?: boolean;
}) {
  const body = (
    <>
      {lines.length === 0 ? (
        <Empty icon={<ShoppingBag className="size-6" />} title="ตะกร้าว่าง">
          แตะเมนูเพื่อเพิ่ม
        </Empty>
      ) : (
        <div className="divide-y divide-line">
          {lines.map((l) => (
            <div key={l.key} className="flex gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-cream">{l.name}</div>
                {l.summary ? <div className="mt-0.5 text-sm text-cream-2">{l.summary}</div> : null}
                {l.note ? <div className="mt-0.5 text-sm text-brass">“{l.note}”</div> : null}
                <div className="mt-2 flex items-center gap-3">
                  <Stepper size="sm" value={l.qty} min={1} max={20} onChange={(q) => onChange((c) => c.map((x) => (x.key === l.key ? { ...x, qty: q } : x)))} />
                  <IconButton label="ลบ" className="size-8" onClick={() => onChange((c) => c.filter((x) => x.key !== l.key))}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </div>
              <Baht value={l.qty * l.unitPrice} className="pt-0.5 font-medium text-cream" />
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 flex items-baseline justify-between border-t border-line-strong pt-4">
        <span className="text-cream-2">รวม</span>
        <Baht value={total} className="font-display text-2xl text-brass-hi" />
      </div>
      <Button size="lg" className="mt-4 w-full" disabled={!lines.length || !canOrder} loading={sending} onClick={onSubmit}>
        <Flame className="size-5" /> สั่งเลย
      </Button>
      <p className="mt-3 text-center text-xs text-muted">ชำระเงินที่เคาน์เตอร์</p>
    </>
  );
  if (bare) return body;
  return (
    <div className="rounded-[28px] border border-line bg-ink-900/70 p-5">
      <div className="mb-1 flex items-center gap-2 font-display text-xl">
        <ShoppingBag className="size-5 text-brass" /> ตะกร้า
      </div>
      {body}
    </div>
  );
}

const STATUS = {
  new: { label: "รอคิว", tone: "text-cream-2", dot: "bg-cream-2/60", icon: Clock3 },
  cooking: { label: "กำลังทำ", tone: "text-amber", dot: "bg-amber", icon: ChefHat },
  done: { label: "เสร็จแล้ว", tone: "text-jade", dot: "bg-jade", icon: CircleCheck },
  cancelled: { label: "ยกเลิก", tone: "text-muted", dot: "bg-muted", icon: X },
} as const;

function OrdersView({ items }: { items: State["items"] }) {
  if (!items.length) {
    return (
      <Empty icon={<ReceiptText className="size-6" />} title="ยังไม่มีรายการ">
        สั่งแล้วจะแสดงสถานะที่นี่
      </Empty>
    );
  }
  const groups = new Map<string, State["items"]>();
  for (const it of items) {
    const k = clock(it.createdAt);
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  const total = items.filter((i) => i.status !== "cancelled").reduce((a, i) => a + i.qty * i.unitPrice, 0);
  return (
    <div className="space-y-6 pt-2">
      {[...groups.entries()].map(([time, its]) => (
        <div key={time}>
          <div className="mb-2 text-xs tracking-[0.2em] text-muted">{time}</div>
          <div className="divide-y divide-line rounded-[22px] border border-line bg-ink-900/60 px-4">
            {its.map((it) => {
              const st = STATUS[it.status];
              const Icon = st.icon;
              return (
                <div key={it.id} className={cn("flex items-start gap-3 py-3.5", it.status === "cancelled" && "opacity-50")}>
                  <span className="mt-0.5 font-display text-lg text-brass tabular-nums">{it.qty}×</span>
                  <div className="min-w-0 flex-1">
                    <div className={cn("font-medium", it.status === "cancelled" && "line-through")}>{it.name}</div>
                    {it.options.length ? <div className="text-sm text-cream-2">{it.options.map((o) => (o.count > 1 ? `${o.choice}×${o.count}` : o.choice)).join(" · ")}</div> : null}
                    {it.note ? <div className="text-sm text-brass">“{it.note}”</div> : null}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Baht value={it.qty * it.unitPrice} className="text-cream" />
                    <span className={cn("inline-flex items-center gap-1 text-xs", st.tone)}>
                      <Icon className={cn("size-3.5", it.status === "cooking" && "animate-pulse")} />
                      {st.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between rounded-[22px] border border-brass/25 bg-brass/[0.06] px-5 py-4">
        <div>
          <div className="text-sm text-cream-2">ยอดรวม</div>
          <div className="text-xs text-muted">ชำระที่เคาน์เตอร์</div>
        </div>
        <Baht value={total} className="font-display text-3xl text-brass-hi" />
      </div>
    </div>
  );
}
