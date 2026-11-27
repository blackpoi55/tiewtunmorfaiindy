"use client";
import { ChefHat, Crown, Plus } from "lucide-react";
import { useState } from "react";
import { Button, Card, Field, FullLoader, Input, Pill, Segmented, Sheet, Switch, cn, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

type Data = RpcOut<"admin.accounts">;
type Account = Data["accounts"][number];

export default function AccountsPage() {
  const { data, reload } = useLive("admin.accounts", undefined, { pollSec: 60 });
  const [edit, setEdit] = useState<Partial<Account> | null>(null);
  if (!data) return <FullLoader />;
  const kname = new Map(data.kitchens.map((k) => [k.id, k.name]));
  return (
    <div>
      <PageHeader
        title="บัญชีพนักงาน"
        sub="บัญชีรวมต่อจุด เช่น เคาน์เตอร์ 1 บัญชี ครัวละ 1 บัญชี"
        actions={
          <Button onClick={() => setEdit({ role: "kitchen", isActive: true, kitchenIds: [] })}>
            <Plus className="size-4" /> เพิ่มบัญชี
          </Button>
        }
      />
      <div className="px-4 pb-10 sm:px-8">
        <Card className="divide-y divide-line">
          {data.accounts.map((a) => (
            <button key={a.id} onClick={() => setEdit(a)} className={cn("flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-ink-850", !a.isActive && "opacity-50")}>
              <span className="grid size-11 place-items-center rounded-2xl bg-ink-800 text-brass">{a.role === "admin" ? <Crown className="size-5" strokeWidth={1.6} /> : <ChefHat className="size-5" strokeWidth={1.6} />}</span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{a.displayName}</div>
                <div className="truncate text-sm text-muted">
                  @{a.username} · {a.role === "admin" ? "แอดมิน" : a.kitchenIds.map((k) => kname.get(k)).join(", ") || "ยังไม่ได้ผูกครัว"}
                </div>
              </div>
              {!a.isActive ? <Pill>ปิดใช้</Pill> : null}
            </button>
          ))}
        </Card>
      </div>
      {edit ? <AccountEditor a={edit} kitchens={data.kitchens} onClose={() => setEdit(null)} onSaved={reload} /> : null}
    </div>
  );
}

function AccountEditor({ a, kitchens, onClose, onSaved }: { a: Partial<Account>; kitchens: Data["kitchens"]; onClose: () => void; onSaved: () => void }) {
  const [username, setUsername] = useState(a.username ?? "");
  const [displayName, setDisplayName] = useState(a.displayName ?? "");
  const [role, setRole] = useState<"admin" | "kitchen">(a.role ?? "kitchen");
  const [kids, setKids] = useState<number[]>(a.kitchenIds ?? []);
  const [active, setActive] = useState(a.isActive ?? true);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const isNew = !a.id;
  return (
    <Sheet open onClose={onClose} title={isNew ? "เพิ่มบัญชี" : "แก้ไขบัญชี"}>
      <div className="space-y-4 px-5 pb-6">
        <Segmented
          className="w-full"
          value={role}
          onChange={setRole}
          options={[
            { value: "kitchen", label: "ครัว" },
            { value: "admin", label: "แอดมิน" },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label="ชื่อที่แสดง">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Field>
          <Field label="ชื่อผู้ใช้" hint="a-z 0-9">
            <Input autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} />
          </Field>
        </div>
        {role === "kitchen" ? (
          <div>
            <div className="mb-2 text-[13px] font-medium text-cream-2">ดูออเดอร์ของครัว</div>
            <div className="flex flex-wrap gap-2">
              {kitchens.map((k) => {
                const on = kids.includes(k.id);
                return (
                  <button
                    key={k.id}
                    onClick={() => setKids(on ? kids.filter((x) => x !== k.id) : [...kids, k.id])}
                    className={cn("h-10 rounded-full border px-4 text-sm", on ? "border-brass bg-brass/15 text-brass-hi" : "border-line-strong text-cream-2")}
                  >
                    {k.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        <Field label={isNew ? "รหัสผ่าน" : "ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)"} hint="อย่างน้อย 6 ตัว · ล็อกอินครั้งแรกจะให้เปลี่ยนเอง">
          <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {!isNew ? (
          <div className="flex items-center justify-between rounded-2xl border border-line px-4 py-3">
            <span className="text-sm text-cream-2">เปิดใช้งาน</span>
            <Switch checked={active} onChange={setActive} label="เปิดใช้งาน" />
          </div>
        ) : null}
        <Button
          className="w-full"
          loading={busy}
          disabled={!username || !displayName || (isNew && password.length < 6) || (role === "kitchen" && kids.length === 0)}
          onClick={async () => {
            setBusy(true);
            try {
              await rpc("admin.accountSave", { id: a.id, username, displayName, role, kitchenIds: kids, isActive: active, password: password || undefined });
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
    </Sheet>
  );
}
