"use client";
import { ArrowDown, ArrowUp, ImagePlus, Layers, Plus, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { DishArt } from "@/components/brand";
import { Baht, Button, Card, ConfirmDialog, Field, FullLoader, IconButton, Input, Pill, Segmented, Select, Sheet, Spinner, Switch, Textarea, cn, useToast } from "@/components/ui";
import { uploadImage } from "@/lib/image-client";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

type Menu = RpcOut<"admin.menu">;
type Item = Menu["categories"][number]["items"][number];
type Group = Menu["groups"][number];
type Category = Menu["categories"][number];

const toBaht = (s: number) => String(s / 100);
const toSatang = (b: string) => Math.round(Number(b || 0) * 100);

export default function MenuAdminPage() {
  const { data, reload } = useLive("admin.menu", undefined, { pollSec: 30 });
  const [tab, setTab] = useState<"items" | "groups" | "cats">("items");
  const [cat, setCat] = useState<number | "all">("all");
  const [editing, setEditing] = useState<Partial<Item> | null>(null);
  const [editGroup, setEditGroup] = useState<Partial<Group> | null>(null);
  const toast = useToast();

  if (!data) return <FullLoader />;
  const kname = new Map(data.kitchens.map((k) => [k.id, k.name]));
  const shown = data.categories.filter((c) => cat === "all" || c.id === cat);

  const move = async (list: number[], idx: number, dir: -1 | 1, kind: "item" | "cat") => {
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[idx], next[j]] = [next[j], next[idx]];
    await rpc(kind === "item" ? "admin.itemReorder" : "admin.categoryReorder", { ids: next });
    void reload();
  };

  return (
    <div>
      <PageHeader
        title="เมนู"
        sub={`${data.categories.reduce((a, c) => a + c.items.length, 0)} รายการ · ${data.categories.length} หมวด`}
        actions={
          tab === "items" ? (
            <Button onClick={() => setEditing({ categoryId: cat === "all" ? data.categories[0]?.id : cat, kitchenId: data.kitchens[0]?.id, status: "available", groupIds: [], basePrice: 0 })}>
              <Plus className="size-4" /> เพิ่มเมนู
            </Button>
          ) : tab === "groups" ? (
            <Button onClick={() => setEditGroup({ name: "", minSelect: 1, maxSelect: 1, allowRepeat: false, choices: [] })}>
              <Plus className="size-4" /> เพิ่มกลุ่มตัวเลือก
            </Button>
          ) : (
            <NewCategory onDone={reload} />
          )
        }
      />
      <div className="px-4 sm:px-8">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "items", label: "เมนู" },
            { value: "groups", label: "ตัวเลือก" },
            { value: "cats", label: "หมวด" },
          ]}
        />
      </div>

      {tab === "items" ? (
        <div className="px-4 pt-4 pb-10 sm:px-8">
          <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {[{ id: "all" as const, name: "ทั้งหมด" }, ...data.categories].map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={cn("h-9 shrink-0 rounded-full border px-4 text-sm whitespace-nowrap", cat === c.id ? "border-brass/60 bg-brass/15 text-brass-hi" : "border-line text-cream-2")}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="space-y-8">
            {shown.map((c) => (
              <section key={c.id}>
                <h2 className="mb-3 flex items-baseline gap-3 font-display text-xl">
                  {c.name}
                  {!c.isActive ? <Pill>ซ่อนหมวด</Pill> : null}
                </h2>
                <Card className="divide-y divide-line overflow-hidden">
                  {c.items.length === 0 ? <p className="px-5 py-6 text-sm text-muted">ยังไม่มีเมนู</p> : null}
                  {c.items.map((it, idx) => (
                    <div key={it.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                      <button onClick={() => setEditing(it)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <DishArt src={it.imageUrl} name={it.name} category={c.name} className="size-14 shrink-0" rounded="rounded-xl" />
                        <div className="min-w-0">
                          <div className={cn("truncate font-medium", it.status === "hidden" && "text-muted")}>{it.name}</div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                            <Baht value={it.basePrice} className="text-sm text-brass-hi" />
                            <span>{kname.get(it.kitchenId)}</span>
                            {it.groupIds.length ? <span>· ตัวเลือก {it.groupIds.length}</span> : null}
                            {it.sellWindows?.length ? <span>· จำกัดเวลา</span> : null}
                          </div>
                        </div>
                      </button>
                      {it.status === "hidden" ? <Pill>ซ่อน</Pill> : null}
                      <div className="hidden flex-col sm:flex">
                        <button aria-label="เลื่อนขึ้น" className="p-0.5 text-muted hover:text-cream disabled:opacity-20" disabled={idx === 0} onClick={() => move(c.items.map((x) => x.id), idx, -1, "item")}>
                          <ArrowUp className="size-4" />
                        </button>
                        <button aria-label="เลื่อนลง" className="p-0.5 text-muted hover:text-cream disabled:opacity-20" disabled={idx === c.items.length - 1} onClick={() => move(c.items.map((x) => x.id), idx, 1, "item")}>
                          <ArrowDown className="size-4" />
                        </button>
                      </div>
                      {it.status !== "hidden" ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <Switch
                            checked={it.status === "available"}
                            label="มีขาย"
                            onChange={async (on) => {
                              try {
                                await rpc("admin.itemSave", { ...it, sellWindows: it.sellWindows as [string, string][] | null, status: on ? "available" : "sold_out" });
                                void reload();
                              } catch (e) {
                                toast.error((e as Error).message);
                              }
                            }}
                          />
                          <span className={cn("text-[10px]", it.status === "available" ? "text-jade" : "text-chili")}>{it.status === "available" ? "มี" : "หมด"}</span>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </Card>
              </section>
            ))}
          </div>
        </div>
      ) : tab === "groups" ? (
        <div className="grid gap-3 px-4 pt-4 pb-10 sm:grid-cols-2 sm:px-8 xl:grid-cols-3">
          {data.groups.map((g) => {
            const used = data.categories.flatMap((c) => c.items).filter((i) => i.groupIds.includes(g.id)).length;
            return (
              <button key={g.id} onClick={() => setEditGroup(g)} className="rounded-3xl border border-line bg-ink-900/70 p-5 text-left transition hover:border-brass/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-lg">{g.name}</span>
                  <Pill tone={g.minSelect > 0 ? "brass" : "neutral"}>{g.minSelect > 0 ? (g.minSelect === g.maxSelect ? `ต้องเลือก ${g.maxSelect}` : `เลือก ${g.minSelect}–${g.maxSelect}`) : `ไม่บังคับ · สูงสุด ${g.maxSelect}`}</Pill>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {g.choices.map((c) => (
                    <span key={c.id} className={cn("rounded-lg bg-ink-800 px-2 py-0.5 text-xs text-cream-2", c.isSoldOut && "line-through opacity-50")}>
                      {c.name}
                      {c.priceDelta ? ` +${c.priceDelta / 100}` : ""}
                    </span>
                  ))}
                </div>
                <div className="mt-3 text-xs text-muted">
                  ใช้กับ {used} เมนู{g.allowRepeat ? " · เลือกซ้ำได้" : ""}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="px-4 pt-4 pb-10 sm:px-8">
          <Card className="divide-y divide-line">
            {data.categories.map((c, idx) => (
              <CategoryRow key={c.id} c={c} first={idx === 0} last={idx === data.categories.length - 1} onMove={(d) => move(data.categories.map((x) => x.id), idx, d, "cat")} onDone={reload} />
            ))}
          </Card>
        </div>
      )}

      {editing ? <ItemEditor item={editing} menu={data} onClose={() => setEditing(null)} onSaved={reload} /> : null}
      {editGroup ? <GroupEditor group={editGroup} onClose={() => setEditGroup(null)} onSaved={reload} /> : null}
    </div>
  );
}

function NewCategory({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const toast = useToast();
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" /> เพิ่มหมวด
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="เพิ่มหมวด">
        <div className="space-y-4 px-5 pb-6">
          <Field label="ชื่อหมวด">
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button
            className="w-full"
            disabled={!name.trim()}
            onClick={async () => {
              try {
                await rpc("admin.categorySave", { name });
                setName("");
                setOpen(false);
                onDone();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            บันทึก
          </Button>
        </div>
      </Sheet>
    </>
  );
}

function CategoryRow({ c, first, last, onMove, onDone }: { c: Category; first: boolean; last: boolean; onMove: (d: -1 | 1) => void; onDone: () => void }) {
  const [name, setName] = useState(c.name);
  const [subtitle, setSubtitle] = useState(c.subtitle);
  const [del, setDel] = useState(false);
  const toast = useToast();
  const dirty = name !== c.name || subtitle !== c.subtitle;
  const save = async (patch: Partial<Category> = {}) => {
    try {
      await rpc("admin.categorySave", { id: c.id, name, subtitle, sort: c.sort, isActive: c.isActive, ...patch });
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="flex flex-col">
        <button aria-label="เลื่อนขึ้น" disabled={first} onClick={() => onMove(-1)} className="p-0.5 text-muted hover:text-cream disabled:opacity-20">
          <ArrowUp className="size-4" />
        </button>
        <button aria-label="เลื่อนลง" disabled={last} onClick={() => onMove(1)} className="p-0.5 text-muted hover:text-cream disabled:opacity-20">
          <ArrowDown className="size-4" />
        </button>
      </div>
      <Input className="h-10 max-w-48 flex-1" value={name} onChange={(e) => setName(e.target.value)} />
      <Input className="h-10 min-w-40 flex-[2]" placeholder="คำอธิบายสั้นๆ" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
      {dirty ? (
        <Button size="sm" onClick={() => save()}>
          บันทึก
        </Button>
      ) : null}
      <div className="flex items-center gap-2 text-xs text-muted">
        แสดง
        <Switch checked={c.isActive} onChange={(v) => save({ isActive: v })} label="แสดงหมวด" />
      </div>
      <IconButton label="ลบหมวด" onClick={() => setDel(true)}>
        <Trash2 className="size-4" />
      </IconButton>
      <ConfirmDialog
        open={del}
        title={`ลบหมวด ${c.name}`}
        body={c.items.length ? "ต้องย้ายหรือลบเมนูในหมวดนี้ก่อน" : "ลบแล้วกู้คืนไม่ได้"}
        tone="danger"
        confirmLabel="ลบ"
        onClose={() => setDel(false)}
        onConfirm={async () => {
          await rpc("admin.categoryDelete", { id: c.id });
          onDone();
        }}
      />
    </div>
  );
}

function ItemEditor({ item, menu, onClose, onSaved }: { item: Partial<Item>; menu: Menu; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: item.name ?? "",
    description: item.description ?? "",
    price: item.basePrice !== undefined ? toBaht(item.basePrice) : "",
    categoryId: item.categoryId ?? menu.categories[0]?.id,
    kitchenId: item.kitchenId ?? menu.kitchens[0]?.id,
    status: item.status ?? "available",
    imageUrl: item.imageUrl ?? null,
    groupIds: item.groupIds ?? [],
    windows: (item.sellWindows ?? []) as [string, string][],
  });
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const catName = useMemo(() => menu.categories.find((c) => c.id === f.categoryId)?.name ?? "", [menu, f.categoryId]);

  const save = async () => {
    setBusy(true);
    try {
      await rpc("admin.itemSave", {
        id: item.id,
        name: f.name,
        description: f.description,
        basePrice: toSatang(f.price),
        categoryId: f.categoryId!,
        kitchenId: f.kitchenId!,
        status: f.status,
        imageUrl: f.imageUrl,
        groupIds: f.groupIds,
        sellWindows: f.windows.length ? f.windows : null,
        sort: item.sort ?? 0,
      });
      toast.ok("บันทึกแล้ว");
      onSaved();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={item.id ? "แก้ไขเมนู" : "เมนูใหม่"} wide>
      <div className="grid gap-6 px-5 pb-6 sm:grid-cols-[220px_1fr]">
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setUploading(true);
              try {
                set("imageUrl", await uploadImage(file, "menu"));
              } catch (err) {
                toast.error((err as Error).message);
              } finally {
                setUploading(false);
              }
            }}
          />
          <button onClick={() => fileRef.current?.click()} className="group relative block w-full overflow-hidden rounded-3xl">
            <DishArt src={f.imageUrl} name={f.name || "เมนู"} category={catName} className="aspect-square w-full" rounded="rounded-3xl" />
            <span className="absolute inset-0 grid place-items-center bg-ink-950/50 opacity-0 transition group-hover:opacity-100">
              {uploading ? <Spinner /> : <ImagePlus className="size-7 text-cream" />}
            </span>
            {uploading ? (
              <span className="absolute inset-0 grid place-items-center bg-ink-950/60">
                <Spinner />
              </span>
            ) : null}
          </button>
          <div className="mt-2 flex justify-center gap-3 text-sm">
            <button className="text-brass hover:text-brass-hi" onClick={() => fileRef.current?.click()}>
              {f.imageUrl ? "เปลี่ยนรูป" : "ใส่รูป"}
            </button>
            {f.imageUrl ? (
              <button className="text-muted hover:text-cream" onClick={() => set("imageUrl", null)}>
                เอารูปออก
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <Field label="ชื่อเมนู">
            <Input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="ราคา (บาท)">
              <Input inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value.replace(/[^0-9.]/g, ""))} />
            </Field>
            <Field label="สถานะ">
              <Select value={f.status} onChange={(e) => set("status", e.target.value as Item["status"])}>
                <option value="available">มีขาย</option>
                <option value="sold_out">หมด</option>
                <option value="hidden">ซ่อน</option>
              </Select>
            </Field>
            <Field label="หมวด">
              <Select value={f.categoryId} onChange={(e) => set("categoryId", Number(e.target.value))}>
                {menu.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="ส่งไปครัว">
              <Select value={f.kitchenId} onChange={(e) => set("kitchenId", Number(e.target.value))}>
                {menu.kitchens.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="คำอธิบาย (ไม่บังคับ)">
            <Textarea className="min-h-14" value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={200} />
          </Field>

          <div>
            <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-cream-2">
              <Layers className="size-4 text-brass" /> กลุ่มตัวเลือก
            </div>
            <div className="flex flex-wrap gap-2">
              {menu.groups.map((g) => {
                const on = f.groupIds.includes(g.id);
                const order = f.groupIds.indexOf(g.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => set("groupIds", on ? f.groupIds.filter((x) => x !== g.id) : [...f.groupIds, g.id])}
                    className={cn("flex h-10 items-center gap-2 rounded-full border px-4 text-sm", on ? "border-brass bg-brass/15 text-brass-hi" : "border-line-strong text-cream-2")}
                  >
                    {on ? <span className="grid size-5 place-items-center rounded-full bg-brass text-[11px] font-bold text-ink-950">{order + 1}</span> : null}
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-cream-2">ขายเฉพาะช่วงเวลา</span>
              <Switch checked={f.windows.length > 0} onChange={(v) => set("windows", v ? [["11:00", "14:00"], ["17:00", "24:00"]] : [])} label="ขายเฉพาะช่วงเวลา" />
            </div>
            {f.windows.length ? (
              <div className="mt-3 space-y-2">
                {f.windows.map((w, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input type="time" className="h-10" value={w[0]} onChange={(e) => set("windows", f.windows.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                    <span className="text-muted">–</span>
                    <Input
                      className="h-10"
                      value={w[1]}
                      placeholder="24:00"
                      onChange={(e) => set("windows", f.windows.map((x, j) => (j === i ? [x[0], e.target.value] : x)))}
                    />
                    <IconButton label="ลบช่วงเวลา" onClick={() => set("windows", f.windows.filter((_, j) => j !== i))}>
                      <X className="size-4" />
                    </IconButton>
                  </div>
                ))}
                <button className="text-sm text-brass" onClick={() => set("windows", [...f.windows, ["17:00", "24:00"]])}>
                  + เพิ่มช่วงเวลา
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <div className="sticky bottom-0 flex gap-3 border-t border-line bg-ink-900/95 px-5 py-4 backdrop-blur">
        {item.id ? (
          <Button variant="ghost" onClick={() => setDel(true)}>
            <Trash2 className="size-4" /> ลบ
          </Button>
        ) : null}
        <div className="flex-1" />
        <Button variant="outline" onClick={onClose}>
          ยกเลิก
        </Button>
        <Button loading={busy} disabled={!f.name.trim() || f.price === "" || uploading} onClick={save}>
          บันทึก
        </Button>
      </div>
      <ConfirmDialog
        open={del}
        title={`ลบ ${item.name}`}
        body="ประวัติการขายเดิมยังอยู่ แต่เมนูจะหายจากหน้าลูกค้า"
        tone="danger"
        confirmLabel="ลบเมนู"
        onClose={() => setDel(false)}
        onConfirm={async () => {
          await rpc("admin.itemDelete", { id: item.id! });
          onSaved();
          onClose();
        }}
      />
    </Sheet>
  );
}

type ChoiceDraft = { id?: number; name: string; price: string; isSoldOut: boolean };

function GroupEditor({ group, onClose, onSaved }: { group: Partial<Group>; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(group.name ?? "");
  const [min, setMin] = useState(group.minSelect ?? 1);
  const [max, setMax] = useState(group.maxSelect ?? 1);
  const [repeat, setRepeat] = useState(group.allowRepeat ?? false);
  const [choices, setChoices] = useState<ChoiceDraft[]>(
    group.choices?.length ? group.choices.map((c) => ({ id: c.id, name: c.name, price: toBaht(c.priceDelta), isSoldOut: c.isSoldOut })) : [{ name: "", price: "0", isSoldOut: false }],
  );
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);

  return (
    <Sheet open onClose={onClose} title={group.id ? "แก้ไขกลุ่มตัวเลือก" : "กลุ่มตัวเลือกใหม่"} wide>
      <div className="space-y-5 px-5 pb-6">
        <Field label="ชื่อกลุ่ม" hint="ลูกค้าจะเห็นเป็นหัวข้อ เช่น เลือกเส้น, ขนาด">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="ต้องเลือกอย่างน้อย" hint="0 = ไม่บังคับ">
            <Input inputMode="numeric" value={min} onChange={(e) => setMin(Number(e.target.value.replace(/\D/g, "") || 0))} />
          </Field>
          <Field label="เลือกได้มากสุด">
            <Input inputMode="numeric" value={max} onChange={(e) => setMax(Number(e.target.value.replace(/\D/g, "") || 0))} />
          </Field>
          <div className="space-y-1.5">
            <span className="text-[13px] font-medium text-cream-2">เลือกซ้ำได้</span>
            <div className="flex h-11 items-center">
              <Switch checked={repeat} onChange={setRepeat} label="เลือกซ้ำได้" />
            </div>
          </div>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-medium text-cream-2">ตัวเลือก</div>
          <div className="space-y-2">
            {choices.map((c, i) => (
              <div key={c.id ?? `new-${i}`} className="flex items-center gap-2">
                <Input className="h-10 flex-[2]" placeholder="ชื่อ" value={c.name} onChange={(e) => setChoices((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} />
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">+฿</span>
                  <Input className="h-10 pl-9" inputMode="decimal" value={c.price} onChange={(e) => setChoices((x) => x.map((y, j) => (j === i ? { ...y, price: e.target.value.replace(/[^0-9.-]/g, "") } : y)))} />
                </div>
                <div className="flex flex-col items-center">
                  <Switch checked={!c.isSoldOut} onChange={(v) => setChoices((x) => x.map((y, j) => (j === i ? { ...y, isSoldOut: !v } : y)))} label="มี" />
                </div>
                <IconButton label="ลบตัวเลือก" onClick={() => setChoices((x) => x.filter((_, j) => j !== i))}>
                  <X className="size-4" />
                </IconButton>
              </div>
            ))}
          </div>
          <button className="mt-3 text-sm text-brass" onClick={() => setChoices((x) => [...x, { name: "", price: "0", isSoldOut: false }])}>
            + เพิ่มตัวเลือก
          </button>
        </div>
      </div>
      <div className="sticky bottom-0 flex gap-3 border-t border-line bg-ink-900/95 px-5 py-4 backdrop-blur">
        {group.id ? (
          <Button variant="ghost" onClick={() => setDel(true)}>
            <Trash2 className="size-4" /> ลบ
          </Button>
        ) : null}
        <div className="flex-1" />
        <Button variant="outline" onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          loading={busy}
          disabled={!name.trim() || choices.some((c) => !c.name.trim()) || !choices.length}
          onClick={async () => {
            setBusy(true);
            try {
              await rpc("admin.groupSave", {
                id: group.id,
                name,
                minSelect: min,
                maxSelect: max,
                allowRepeat: repeat,
                choices: choices.map((c) => ({ id: c.id, name: c.name, priceDelta: toSatang(c.price), isSoldOut: c.isSoldOut })),
              });
              toast.ok("บันทึกแล้ว");
              onSaved();
              onClose();
            } catch (e) {
              toast.error((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          บันทึก
        </Button>
      </div>
      <ConfirmDialog
        open={del}
        title={`ลบกลุ่ม ${group.name}`}
        body="เมนูที่ใช้กลุ่มนี้จะไม่มีตัวเลือกนี้อีก"
        tone="danger"
        confirmLabel="ลบ"
        onClose={() => setDel(false)}
        onConfirm={async () => {
          await rpc("admin.groupDelete", { id: group.id! });
          onSaved();
          onClose();
        }}
      />
    </Sheet>
  );
}
