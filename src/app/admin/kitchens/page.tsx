"use client";
import { ChefHat, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Card, ConfirmDialog, Field, FullLoader, IconButton, Input, Pill, Sheet, Switch, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

type Kitchen = RpcOut<"admin.menu">["kitchens"][number];

export default function KitchensPage() {
  const { data, reload } = useLive("admin.menu", undefined, { pollSec: 30 });
  const [edit, setEdit] = useState<Partial<Kitchen> | null>(null);
  const [del, setDel] = useState<Kitchen | null>(null);
  if (!data) return <FullLoader />;
  const items = data.categories.flatMap((c) => c.items);
  return (
    <div>
      <PageHeader
        title="ครัว"
        sub="เมนูแต่ละรายการจะถูกส่งไปที่ครัวที่เลือกไว้"
        actions={
          <Button onClick={() => setEdit({ name: "", lateMinutes: 15, isActive: true })}>
            <Plus className="size-4" /> เพิ่มครัว
          </Button>
        }
      />
      <div className="grid gap-3 px-4 pb-10 sm:grid-cols-2 sm:px-8 xl:grid-cols-3">
        {data.kitchens.map((k) => {
          const count = items.filter((i) => i.kitchenId === k.id).length;
          return (
            <Card key={k.id} className="p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-ink-800 text-brass">
                  <ChefHat className="size-5" strokeWidth={1.6} />
                </span>
                <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(k)}>
                  <div className="font-display text-lg">{k.name}</div>
                  <div className="text-sm text-muted">
                    {count} เมนู · เตือนเมื่อเกิน {k.lateMinutes} นาที
                  </div>
                </button>
                {!k.isActive ? <Pill>ปิดใช้</Pill> : null}
                <IconButton label="ลบครัว" onClick={() => setDel(k)}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            </Card>
          );
        })}
      </div>
      {edit ? <KitchenEditor k={edit} onClose={() => setEdit(null)} onSaved={reload} /> : null}
      <ConfirmDialog
        open={!!del}
        title={`ลบ ${del?.name ?? ""}`}
        body="ต้องย้ายเมนูของครัวนี้ไปครัวอื่นก่อน · ถ้ามีประวัติออเดอร์จะปิดใช้แทน"
        tone="danger"
        confirmLabel="ลบ"
        onClose={() => setDel(null)}
        onConfirm={async () => {
          await rpc("admin.kitchenDelete", { id: del!.id });
          void reload();
        }}
      />
    </div>
  );
}

function KitchenEditor({ k, onClose, onSaved }: { k: Partial<Kitchen>; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(k.name ?? "");
  const [late, setLate] = useState(String(k.lateMinutes ?? 15));
  const [active, setActive] = useState(k.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Sheet open onClose={onClose} title={k.id ? "แก้ไขครัว" : "เพิ่มครัว"}>
      <div className="space-y-4 px-5 pb-6">
        <Field label="ชื่อครัว">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="เตือนสีแดงเมื่อรอเกิน (นาที)">
          <Input inputMode="numeric" value={late} onChange={(e) => setLate(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <div className="flex items-center justify-between rounded-2xl border border-line px-4 py-3">
          <span className="text-sm text-cream-2">ใช้งาน</span>
          <Switch checked={active} onChange={setActive} label="ใช้งาน" />
        </div>
        <Button
          className="w-full"
          loading={busy}
          disabled={!name.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await rpc("admin.kitchenSave", { id: k.id, name, lateMinutes: Number(late || 15), isActive: active });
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
    </Sheet>
  );
}
