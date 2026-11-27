import { describe, expect, it } from "vitest";
import { buildPaymentLines, cashChange, outstanding } from "./billing";

const items = [
  { id: 1, unitPrice: 6000, qty: 2, status: "done" as const, paidQty: 0 },
  { id: 2, unitPrice: 2500, qty: 1, status: "done" as const, paidQty: 1 },
  { id: 3, unitPrice: 9500, qty: 1, status: "cancelled" as const, paidQty: 0 },
  { id: 4, unitPrice: 1000, qty: 3, status: "new" as const, paidQty: 1 },
];

describe("outstanding", () => {
  it("lists unpaid qty for non-cancelled items and total", () => {
    const r = outstanding(items);
    expect(r.lines).toEqual([
      { orderItemId: 1, qty: 2, unitPrice: 6000, amount: 12000 },
      { orderItemId: 4, qty: 2, unitPrice: 1000, amount: 2000 },
    ]);
    expect(r.total).toBe(14000);
  });
});

describe("buildPaymentLines", () => {
  it("pays part of a multi-qty item", () => {
    const r = buildPaymentLines(items, [{ orderItemId: 1, qty: 1 }]);
    expect(r).toEqual({ ok: true, lines: [{ orderItemId: 1, qty: 1, amount: 6000 }], total: 6000 });
  });

  it("rejects paying more than remaining", () => {
    expect(buildPaymentLines(items, [{ orderItemId: 4, qty: 3 }]).ok).toBe(false);
    expect(buildPaymentLines(items, [{ orderItemId: 2, qty: 1 }]).ok).toBe(false);
  });

  it("rejects cancelled, unknown, zero and duplicate lines", () => {
    expect(buildPaymentLines(items, [{ orderItemId: 3, qty: 1 }]).ok).toBe(false);
    expect(buildPaymentLines(items, [{ orderItemId: 42, qty: 1 }]).ok).toBe(false);
    expect(buildPaymentLines(items, [{ orderItemId: 1, qty: 0 }]).ok).toBe(false);
    expect(buildPaymentLines(items, []).ok).toBe(false);
    expect(
      buildPaymentLines(items, [
        { orderItemId: 1, qty: 1 },
        { orderItemId: 1, qty: 1 },
      ]).ok,
    ).toBe(false);
  });
});

describe("cashChange", () => {
  it("computes change and rejects short cash", () => {
    expect(cashChange(14000, 20000)).toEqual({ ok: true, change: 6000 });
    expect(cashChange(14000, 14000)).toEqual({ ok: true, change: 0 });
    expect(cashChange(14000, 10000).ok).toBe(false);
  });
});
