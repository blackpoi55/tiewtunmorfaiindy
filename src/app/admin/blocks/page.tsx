"use client";
import { Globe, ShieldBan, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Button, Card, ConfirmDialog, Empty, Field, FullLoader, Input, Pill, Select, Sheet, cn, dateTime, useToast } from "@/components/ui";
import { rpc, useLive } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

export default function BlocksPage() {
  const { data, reload } = useLive("admin.blocks", undefined);
  const [unblock, setUnblock] = useState<number | null>(null);
  const [ipOpen, setIpOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);
  if (!data) return <FullLoader />;
  const active = data.blocks.filter((b) => !b.unblockedAt);
  const past = data.blocks.filter((b) => b.unblockedAt);

  return (
    <div>
      <PageHeader
        title="เครื่องที่บล็อก"
        sub="บล็อกได้จากหน้าโต๊ะ · กดที่ออเดอร์ > บล็อกเครื่อง"
        actions={
          <Button variant="outline" onClick={() => setIpOpen(true)}>
            <Globe className="size-4" /> บล็อก IP ชั่วคราว
          </Button>
        }
      />
      <div className="space-y-6 px-4 pb-10 sm:px-8">
        {active.length === 0 ? (
          <Card>
            <Empty icon={<ShieldCheck className="size-6" />} title="ยังไม่มีเครื่องที่ถูกบล็อก" />
          </Card>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {active.map((b) => (
              <Card key={b.id} className="border-chili/30 p-5">
                <div className="flex items-start gap-3">
                  <ShieldBan className="mt-0.5 size-5 shrink-0 text-chili" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-cream">{b.reason}</div>
                    {b.note ? <div className="mt-1 text-sm whitespace-pre-wrap text-cream-2">{b.note}</div> : null}
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      {b.tableName ? <Pill>{b.tableName}</Pill> : null}
                      <Pill>{dateTime(b.blockedAt)}</Pill>
                      {b.blockedBy ? <Pill>โดย {b.blockedBy}</Pill> : null}
                      {b.scans ? <Pill tone="chili">กลับมาสแกน {b.scans} ครั้ง</Pill> : null}
                    </div>
                    <div className="mt-2 truncate text-xs text-muted">{b.ip ?? "-"} · {b.userAgent?.slice(0, 80) ?? "-"}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setUnblock(b.id)}>
                    ปลดบล็อก
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {data.ipBlocks.length ? (
          <section>
            <h2 className="mb-3 font-display text-xl">IP ที่บล็อกอยู่</h2>
            <Card className="divide-y divide-line">
              {data.ipBlocks.map((b) => (
                <div key={b.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="font-mono">{b.ip}</span>
                  <span className="flex-1 text-cream-2">{b.reason}</span>
                  <span className="text-muted">ถึง {dateTime(b.expiresAt as unknown as string)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await rpc("admin.unblockIp", { id: b.id });
                      void reload();
                    }}
                  >
                    ปลด
                  </Button>
                </div>
              ))}
            </Card>
          </section>
        ) : null}

        <section>
          <h2 className="mb-3 font-display text-xl">การสแกนล่าสุดของเครื่องที่ถูกบล็อก</h2>
          <Card className="divide-y divide-line">
            {data.alerts.length === 0 ? <p className="px-5 py-6 text-sm text-muted">ยังไม่มี</p> : null}
            {data.alerts.slice(0, 30).map((a) => (
              <div key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <Pill tone={a.kind === "blocked" ? "chili" : "amber"}>{a.kind === "blocked" ? "เครื่องที่บล็อก" : "อาจเป็นเครื่องเดิม"}</Pill>
                <span className="flex-1">{a.tableName ?? "-"}</span>
                <span className="text-muted">{dateTime(a.createdAt)}</span>
              </div>
            ))}
          </Card>
        </section>

        {past.length ? (
          <section>
            <button className="text-sm text-muted underline" onClick={() => setShowPast((s) => !s)}>
              {showPast ? "ซ่อน" : "ดู"}ประวัติที่ปลดบล็อกแล้ว ({past.length})
            </button>
            {showPast ? (
              <Card className="mt-3 divide-y divide-line">
                {past.map((b) => (
                  <div key={b.id} className={cn("px-5 py-3 text-sm")}>
                    <span className="text-cream-2">{b.reason}</span>
                    <span className="text-muted">
                      {" "}
                      · บล็อก {dateTime(b.blockedAt)} · ปลด {dateTime(b.unblockedAt!)}
                    </span>
                  </div>
                ))}
              </Card>
            ) : null}
          </section>
        ) : null}
      </div>

      <ConfirmDialog
        open={unblock !== null}
        title="ปลดบล็อกเครื่องนี้"
        body="เครื่องนี้จะกลับมาสั่งอาหารได้"
        confirmLabel="ปลดบล็อก"
        onClose={() => setUnblock(null)}
        onConfirm={async () => {
          await rpc("admin.unblock", { blockId: unblock! });
          void reload();
        }}
      />
      <IpBlockSheet open={ipOpen} onClose={() => setIpOpen(false)} onDone={reload} />
    </div>
  );
}

function IpBlockSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [ip, setIp] = useState("");
  const [hours, setHours] = useState("3");
  const [reason, setReason] = useState("");
  const toast = useToast();
  return (
    <Sheet open={open} onClose={onClose} title="บล็อก IP ชั่วคราว">
      <div className="space-y-4 px-5 pb-6">
        <p className="text-sm text-muted">IP มือถือมักใช้ร่วมกันหลายคน ใช้เฉพาะกรณีจำเป็น</p>
        <Field label="IP">
          <Input value={ip} onChange={(e) => setIp(e.target.value.trim())} placeholder="ดูได้จากหน้าเครื่องที่บล็อก" />
        </Field>
        <Field label="นานเท่าไร">
          <Select value={hours} onChange={(e) => setHours(e.target.value)}>
            {[1, 3, 6, 12, 24].map((h) => (
              <option key={h} value={h}>
                {h} ชั่วโมง
              </option>
            ))}
          </Select>
        </Field>
        <Field label="เหตุผล">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Button
          className="w-full"
          variant="danger"
          disabled={!ip || !reason}
          onClick={async () => {
            try {
              await rpc("admin.blockIp", { ip, hours: Number(hours), reason });
              toast.ok("บล็อก IP แล้ว");
              onDone();
              onClose();
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          บล็อก
        </Button>
      </div>
    </Sheet>
  );
}
