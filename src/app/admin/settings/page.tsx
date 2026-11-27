"use client";
import { KeyRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { QrImage } from "@/components/qr";
import { Button, Card, Field, FullLoader, Input, Segmented, useToast } from "@/components/ui";
import { rpc, useLive, type RpcOut } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

type S = RpcOut<"admin.settings">;

export default function SettingsPage() {
  const [s, setS] = useState<S | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    rpc("admin.settings").then(setS, (e: Error) => toast.error(e.message));
  }, [toast]);
  if (!s) return <FullLoader />;
  const set = <K extends keyof S>(k: K, v: S[K]) => setS({ ...s, [k]: v });
  const num = (k: keyof S) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value.replace(/\D/g, "") || 0) as never);
  const ppDigits = s.promptpayId.replace(/\D/g, "");

  return (
    <div>
      <PageHeader
        title="ตั้งค่าร้าน"
        actions={
          <Link href="/password">
            <Button variant="outline">
              <KeyRound className="size-4" /> เปลี่ยนรหัสผ่านของฉัน
            </Button>
          </Link>
        }
      />
      <div className="grid gap-5 px-4 pb-28 sm:px-8 xl:grid-cols-2">
        <Card className="space-y-4 p-6">
          <h2 className="font-display text-xl">ร้าน</h2>
          <Field label="ชื่อร้าน">
            <Input value={s.shopName} onChange={(e) => set("shopName", e.target.value)} />
          </Field>
          <Field label="สาขา / ที่ตั้ง">
            <Input value={s.branchName} onChange={(e) => set("branchName", e.target.value)} />
          </Field>
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="font-display text-xl">พร้อมเพย์</h2>
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <div className="space-y-4">
              <Field label="เบอร์มือถือ หรือ เลขประจำตัว 13 หลัก">
                <Input inputMode="numeric" value={s.promptpayId} onChange={(e) => set("promptpayId", e.target.value.replace(/[^0-9]/g, ""))} />
              </Field>
              <Field label="ชื่อบัญชี (แสดงใต้ QR)">
                <Input value={s.promptpayName} onChange={(e) => set("promptpayName", e.target.value)} />
              </Field>
            </div>
            <PromptPayPreview id={ppDigits} />
          </div>
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="font-display text-xl">QR ที่โต๊ะ</h2>
          <Segmented
            className="w-full"
            value={s.qrMode}
            onChange={(v) => set("qrMode", v)}
            options={[
              { value: "fixed", label: "QR ถาวร" },
              { value: "per_session", label: "QR ใหม่ทุกรอบ" },
            ]}
          />
          <p className="text-sm text-muted">
            {s.qrMode === "fixed"
              ? "พิมพ์ QR แปะโต๊ะครั้งเดียว · สั่งได้เมื่อแอดมินเปิดโต๊ะ · ออก QR ใหม่ได้ที่หน้าโต๊ะ & QR"
              : "เปิดโต๊ะแล้วระบบสร้าง QR ใหม่ให้ลูกค้าสแกนจากจอ · ปิดบิลแล้ว QR ใช้ไม่ได้"}
          </p>
          <Field label="ปิดการสั่งเมื่อโต๊ะเงียบเกิน (ชั่วโมง)">
            <Input inputMode="numeric" value={s.idleHours} onChange={num("idleHours")} />
          </Field>
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="font-display text-xl">กันสั่งมั่ว & ความเร็ว</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="สั่งได้กี่ครั้ง / 5 นาที / เครื่อง">
              <Input inputMode="numeric" value={s.rateOrdersPer5Min} onChange={num("rateOrdersPer5Min")} />
            </Field>
            <Field label="รายการรอทำสูงสุด / โต๊ะ">
              <Input inputMode="numeric" value={s.maxPendingItemsPerTable} onChange={num("maxPendingItemsPerTable")} />
            </Field>
            <Field label="จอครัว/แอดมิน เช็คทุก (วินาที)">
              <Input inputMode="numeric" value={s.pollStaffSec} onChange={num("pollStaffSec")} />
            </Field>
            <Field label="หน้าลูกค้า เช็คทุก (วินาที)">
              <Input inputMode="numeric" value={s.pollCustomerSec} onChange={num("pollCustomerSec")} />
            </Field>
          </div>
          <p className="text-xs text-muted">ตั้งค่าน้อย = อัปเดตเร็วขึ้น แต่ใช้โควตาเซิร์ฟเวอร์มากขึ้น</p>
        </Card>
      </div>
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-ink-950/90 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-64">
        <div className="flex justify-end">
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await rpc("admin.settingsSave", s);
                toast.ok("บันทึกแล้ว");
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            บันทึกการตั้งค่า
          </Button>
        </div>
      </div>
    </div>
  );
}

function PromptPayPreview({ id }: { id: string }) {
  const valid = [10, 13, 15].includes(id.length);
  const { data } = useLive("admin.promptpayPreview", { id }, { enabled: valid, pollSec: 3600 });
  if (!valid || !data) return null;
  return (
    <div className="text-center">
      <QrImage value={data.payload} dark="#0b1f3a" light="#ffffff" className="w-full p-1" />
      <div className="mt-1 text-[11px] text-muted">สแกนทดสอบได้</div>
    </div>
  );
}
