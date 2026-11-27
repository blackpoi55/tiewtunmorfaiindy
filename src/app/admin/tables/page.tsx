"use client";
import { Plus, Printer, QrCode, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { QrImage, tableUrl } from "@/components/qr";
import { Button, Card, ConfirmDialog, Field, FullLoader, IconButton, Input, Pill, Sheet, Switch, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

type Table = RpcOut<"admin.tables">["tables"][number];

export default function TablesPage() {
  const { data, reload } = useLive("admin.tables", undefined, { pollSec: 30 });
  const [edit, setEdit] = useState<Partial<Table> | null>(null);
  const [qr, setQr] = useState<Table | null>(null);
  const [regen, setRegen] = useState<Table | null>(null);
  const [del, setDel] = useState<Table | null>(null);
  const toast = useToast();

  if (!data) return <FullLoader />;
  const fixed = data.qrMode === "fixed";

  return (
    <div>
      <PageHeader
        title="โต๊ะ & QR"
        sub={fixed ? "โหมด QR ถาวร · แปะ QR ไว้ที่โต๊ะ" : "โหมด QR ใหม่ทุกรอบ · QR แสดงตอนเปิดโต๊ะ"}
        actions={
          <>
            {fixed ? (
              <Link href="/admin/tables/print">
                <Button variant="outline">
                  <Printer className="size-4" /> พิมพ์ QR ทุกโต๊ะ
                </Button>
              </Link>
            ) : null}
            <Button onClick={() => setEdit({ name: `โต๊ะ ${data.tables.length + 1}`, isActive: true })}>
              <Plus className="size-4" /> เพิ่มโต๊ะ
            </Button>
          </>
        }
      />
      <div className="px-4 pb-10 sm:px-8">
        <Card className="divide-y divide-line">
          {data.tables.map((t) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-3">
              <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(t)}>
                <span className="font-display text-lg">{t.name}</span>
                {!t.isActive ? <Pill className="ml-2">ปิดใช้</Pill> : null}
              </button>
              {fixed ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => setQr(t)}>
                    <QrCode className="size-4" /> QR
                  </Button>
                  <IconButton label="ออก QR ใหม่" onClick={() => setRegen(t)}>
                    <RefreshCw className="size-4" />
                  </IconButton>
                </>
              ) : null}
              <IconButton label="ลบโต๊ะ" onClick={() => setDel(t)}>
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          ))}
        </Card>
      </div>

      {edit ? <TableEditor t={edit} onClose={() => setEdit(null)} onSaved={reload} /> : null}

      <Sheet open={!!qr} onClose={() => setQr(null)} title={qr?.name}>
        {qr ? (
          <div className="flex flex-col items-center gap-3 px-6 pb-8">
            <QrImage value={tableUrl(qr.qrToken)} className="w-full max-w-xs" />
            <p className="text-center text-sm break-all text-muted">{tableUrl(qr.qrToken)}</p>
          </div>
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={!!regen}
        title={`ออก QR ใหม่ ${regen?.name ?? ""}`}
        body="QR เดิมของโต๊ะนี้จะใช้ไม่ได้ทันที ต้องพิมพ์ QR ใหม่ไปแปะ"
        confirmLabel="ออก QR ใหม่"
        onClose={() => setRegen(null)}
        onConfirm={async () => {
          await rpc("admin.tableRegenerate", { id: regen!.id });
          toast.ok("ออก QR ใหม่แล้ว");
          void reload();
        }}
      />
      <ConfirmDialog
        open={!!del}
        title={`ลบ ${del?.name ?? ""}`}
        body="ถ้าโต๊ะนี้มีประวัติการขาย ระบบจะปิดใช้แทนการลบ"
        tone="danger"
        confirmLabel="ลบ"
        onClose={() => setDel(null)}
        onConfirm={async () => {
          await rpc("admin.tableDelete", { id: del!.id });
          void reload();
        }}
      />
    </div>
  );
}

function TableEditor({ t, onClose, onSaved }: { t: Partial<Table>; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(t.name ?? "");
  const [active, setActive] = useState(t.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Sheet open onClose={onClose} title={t.id ? "แก้ไขโต๊ะ" : "เพิ่มโต๊ะ"}>
      <div className="space-y-4 px-5 pb-6">
        <Field label="ชื่อโต๊ะ">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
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
              await rpc("admin.tableSave", { id: t.id, name, isActive: active, sort: t.sort ?? 0 });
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
