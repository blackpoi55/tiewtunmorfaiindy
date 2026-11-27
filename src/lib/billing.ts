import type { ItemStatus } from "@/db/schema";

export type BillItem = { id: number; unitPrice: number; qty: number; status: ItemStatus; paidQty: number };
export type OutstandingLine = { orderItemId: number; qty: number; unitPrice: number; amount: number };

export function outstanding(items: BillItem[]) {
  const lines: OutstandingLine[] = [];
  for (const it of items) {
    if (it.status === "cancelled") continue;
    const qty = it.qty - it.paidQty;
    if (qty > 0) lines.push({ orderItemId: it.id, qty, unitPrice: it.unitPrice, amount: qty * it.unitPrice });
  }
  return { lines, total: lines.reduce((a, l) => a + l.amount, 0) };
}

export type PayRequestLine = { orderItemId: number; qty: number };
export type PaymentLine = { orderItemId: number; qty: number; amount: number };

export function buildPaymentLines(
  items: BillItem[],
  req: PayRequestLine[],
): { ok: true; lines: PaymentLine[]; total: number } | { ok: false; error: string } {
  if (!req.length) return { ok: false, error: "ยังไม่ได้เลือกรายการ" };
  const byId = new Map(items.map((i) => [i.id, i]));
  const seen = new Set<number>();
  const lines: PaymentLine[] = [];
  for (const r of req) {
    if (seen.has(r.orderItemId)) return { ok: false, error: "รายการซ้ำ" };
    seen.add(r.orderItemId);
    const it = byId.get(r.orderItemId);
    if (!it || it.status === "cancelled") return { ok: false, error: "รายการไม่ถูกต้อง" };
    if (!Number.isInteger(r.qty) || r.qty <= 0) return { ok: false, error: "จำนวนไม่ถูกต้อง" };
    if (r.qty > it.qty - it.paidQty) return { ok: false, error: "รายการนี้ชำระไปแล้ว" };
    lines.push({ orderItemId: it.id, qty: r.qty, amount: r.qty * it.unitPrice });
  }
  return { ok: true, lines, total: lines.reduce((a, l) => a + l.amount, 0) };
}

export function cashChange(amount: number, received: number): { ok: true; change: number } | { ok: false; error: string } {
  if (!Number.isInteger(received) || received < amount) return { ok: false, error: "รับเงินไม่พอ" };
  return { ok: true, change: received - amount };
}
