"use client";
import { Card, FullLoader, dateTime } from "@/components/ui";
import { formatBaht } from "@/lib/money";
import { useLive } from "@/lib/rpc-client";
import { PageHeader } from "../shell";

const LABEL: Record<string, string> = {
  "table.open": "เปิดโต๊ะ",
  "table.close": "ปิดโต๊ะ",
  "table.move": "ย้ายโต๊ะ",
  "table.extend": "ต่อเวลาสั่ง",
  "table.create": "เพิ่มโต๊ะ",
  "table.update": "แก้ไขโต๊ะ",
  "table.delete": "ลบโต๊ะ",
  "table.regenerate_qr": "ออก QR ใหม่",
  "order_item.cancel": "ยกเลิกรายการ",
  "payment.create": "รับเงิน",
  "payment.void": "ยกเลิกการชำระ",
  "device.block": "บล็อกเครื่อง",
  "device.unblock": "ปลดบล็อกเครื่อง",
  "ip.block": "บล็อก IP",
  "ip.unblock": "ปลดบล็อก IP",
  "menu.create": "เพิ่มเมนู",
  "menu.update": "แก้ไขเมนู",
  "menu.delete": "ลบเมนู",
  "menu.sold_out": "ตั้งเมนูหมด",
  "menu.available": "ตั้งเมนูมีขาย",
  "choice.sold_out": "ตั้งตัวเลือกหมด",
  "choice.available": "ตั้งตัวเลือกมีขาย",
  "option_group.create": "เพิ่มกลุ่มตัวเลือก",
  "option_group.update": "แก้ไขกลุ่มตัวเลือก",
  "option_group.delete": "ลบกลุ่มตัวเลือก",
  "category.create": "เพิ่มหมวด",
  "category.update": "แก้ไขหมวด",
  "category.delete": "ลบหมวด",
  "kitchen.create": "เพิ่มครัว",
  "kitchen.update": "แก้ไขครัว",
  "kitchen.delete": "ลบครัว",
  "account.create": "เพิ่มบัญชี",
  "account.update": "แก้ไขบัญชี",
  "account.change_password": "เปลี่ยนรหัสผ่าน",
  "settings.update": "แก้ตั้งค่าร้าน",
};

function describe(action: string, d: Record<string, unknown> | null): string {
  if (!d) return "";
  const parts: string[] = [];
  if (typeof d.name === "string") parts.push(d.name);
  if (typeof d.table === "string") parts.push(d.table);
  if (typeof d.amount === "number") parts.push(`฿${formatBaht(d.amount)}`);
  if (d.method === "cash") parts.push("เงินสด");
  if (d.method === "transfer") parts.push(d.slipVerified ? "โอน (ตรวจสลิปแล้ว)" : "โอน");
  if (typeof d.priceBefore === "number" && typeof d.priceAfter === "number" && d.priceBefore !== d.priceAfter) parts.push(`ราคา ${formatBaht(d.priceBefore)} → ${formatBaht(d.priceAfter)}`);
  if (typeof d.reason === "string") parts.push(`“${d.reason}”`);
  if (typeof d.username === "string") parts.push(`@${d.username}`);
  if (action === "payment.create" && d.closed) parts.push("ปิดบิล");
  return parts.join(" · ");
}

export default function AuditPage() {
  const { data } = useLive("admin.audit", { limit: 300 });
  if (!data) return <FullLoader />;
  return (
    <div>
      <PageHeader title="ประวัติการทำงาน" sub="300 รายการล่าสุด" />
      <div className="px-4 pb-10 sm:px-8">
        <Card className="divide-y divide-line">
          {data.rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-5 py-3 text-sm">
              <span className="w-28 shrink-0 text-xs text-muted tabular-nums">{dateTime(r.createdAt)}</span>
              <span className="font-medium text-cream">{LABEL[r.action] ?? r.action}</span>
              <span className="min-w-0 flex-1 text-cream-2">{describe(r.action, r.detail as Record<string, unknown> | null)}</span>
              <span className="text-xs text-brass">{r.by ?? "-"}</span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
