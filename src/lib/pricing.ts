import type { OptionSnapshot } from "@/db/schema";

export type PricingChoice = { id: number; name: string; priceDelta: number; isSoldOut: boolean };
export type PricingGroup = {
  id: number;
  name: string;
  minSelect: number;
  maxSelect: number;
  allowRepeat: boolean;
  choices: PricingChoice[];
};
/** groupId -> choiceId -> count */
export type Selections = Record<string, Record<string, number>>;

export type PriceResult = { ok: true; unitPrice: number; snapshot: OptionSnapshot[] } | { ok: false; error: string };

/** Validates option selections against the item's groups and computes the unit price (satang). */
export function priceItem(basePrice: number, groups: PricingGroup[], selections: Selections): PriceResult {
  const sel = selections ?? {};
  const groupIds = new Set(groups.map((g) => String(g.id)));
  for (const gid of Object.keys(sel)) {
    const hasPicks = Object.values(sel[gid] ?? {}).some((n) => Number(n) > 0);
    if (hasPicks && !groupIds.has(gid)) return { ok: false, error: "ตัวเลือกไม่ถูกต้อง" };
  }

  let unitPrice = basePrice;
  const snapshot: OptionSnapshot[] = [];

  for (const g of groups) {
    const picks = sel[String(g.id)] ?? {};
    let total = 0;
    for (const [cid, rawCount] of Object.entries(picks)) {
      const count = Number(rawCount);
      if (!Number.isInteger(count) || count < 0) return { ok: false, error: "ตัวเลือกไม่ถูกต้อง" };
      if (count === 0) continue;
      const choice = g.choices.find((c) => String(c.id) === cid);
      if (!choice) return { ok: false, error: "ตัวเลือกไม่ถูกต้อง" };
      if (choice.isSoldOut) return { ok: false, error: `${choice.name} หมดแล้ว` };
      if (count > 1 && !g.allowRepeat) return { ok: false, error: `${g.name} เลือกซ้ำไม่ได้` };
      total += count;
      unitPrice += choice.priceDelta * count;
      snapshot.push({ group: g.name, choice: choice.name, count, priceDelta: choice.priceDelta });
    }
    if (total < g.minSelect) {
      const need = g.minSelect > 1 ? ` ให้ครบ ${g.minSelect}` : "";
      const what = g.name.startsWith("เลือก") ? g.name : `เลือก${g.name}`;
      return { ok: false, error: `กรุณา${what}${need}` };
    }
    if (total > g.maxSelect) return { ok: false, error: `${g.name} เลือกได้ไม่เกิน ${g.maxSelect}` };
  }
  return { ok: true, unitPrice, snapshot };
}
