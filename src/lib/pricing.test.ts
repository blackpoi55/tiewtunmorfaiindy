import { describe, expect, it } from "vitest";
import { priceItem, type PricingGroup } from "./pricing";

const noodle: PricingGroup = {
  id: 1,
  name: "เลือกเส้น",
  minSelect: 1,
  maxSelect: 1,
  allowRepeat: false,
  choices: [
    { id: 11, name: "เส้นเล็ก", priceDelta: 0, isSoldOut: false },
    { id: 12, name: "เกาเหลา", priceDelta: 500, isSoldOut: false },
    { id: 13, name: "หมี่หยก", priceDelta: 0, isSoldOut: true },
  ],
};
const size: PricingGroup = {
  id: 2,
  name: "ขนาด",
  minSelect: 1,
  maxSelect: 1,
  allowRepeat: false,
  choices: [
    { id: 21, name: "ธรรมดา", priceDelta: 0, isSoldOut: false },
    { id: 22, name: "พิเศษ", priceDelta: 1000, isSoldOut: false },
  ],
};
const egg: PricingGroup = {
  id: 3,
  name: "ไข่ดาว",
  minSelect: 0,
  maxSelect: 1,
  allowRepeat: false,
  choices: [{ id: 31, name: "ไข่ดาว", priceDelta: 1000, isSoldOut: false }],
};
const pot: PricingGroup = {
  id: 4,
  name: "เลือกเส้น 4 ที่",
  minSelect: 4,
  maxSelect: 4,
  allowRepeat: true,
  choices: [
    { id: 41, name: "เส้นเล็ก", priceDelta: 0, isSoldOut: false },
    { id: 42, name: "มาม่า", priceDelta: 0, isSoldOut: false },
  ],
};

describe("priceItem", () => {
  it("pork noodle เกาเหลา พิเศษ = 60 + 5 + 10 = 75", () => {
    const r = priceItem(6000, [noodle, size], { 1: { 12: 1 }, 2: { 22: 1 } });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.unitPrice).toBe(7500);
      expect(r.snapshot).toEqual([
        { group: "เลือกเส้น", choice: "เกาเหลา", count: 1, priceDelta: 500 },
        { group: "ขนาด", choice: "พิเศษ", count: 1, priceDelta: 1000 },
      ]);
    }
  });

  it("requires a choice in mandatory groups", () => {
    const r = priceItem(6000, [noodle, size], { 1: { 11: 1 } });
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("ขนาด");
  });

  it("optional group can be skipped", () => {
    const r = priceItem(6000, [size, egg], { 2: { 21: 1 } });
    expect(r).toMatchObject({ ok: true, unitPrice: 6000 });
  });

  it("rejects too many choices", () => {
    const r = priceItem(6000, [size], { 2: { 21: 1, 22: 1 } });
    expect(r.ok).toBe(false);
  });

  it("rejects repeated choice when repeat not allowed", () => {
    const r = priceItem(6000, [size], { 2: { 22: 2 } });
    expect(r.ok).toBe(false);
  });

  it("hot pot set: exactly 4 noodles with repeats", () => {
    expect(priceItem(20000, [pot], { 4: { 41: 2, 42: 2 } })).toMatchObject({ ok: true, unitPrice: 20000 });
    expect(priceItem(20000, [pot], { 4: { 41: 3 } }).ok).toBe(false);
    expect(priceItem(20000, [pot], { 4: { 41: 5 } }).ok).toBe(false);
  });

  it("rejects sold-out choices", () => {
    const r = priceItem(6000, [noodle, size], { 1: { 13: 1 }, 2: { 21: 1 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("หมี่หยก");
  });

  it("rejects unknown groups and choices", () => {
    expect(priceItem(6000, [size], { 2: { 99: 1 } }).ok).toBe(false);
    expect(priceItem(6000, [size], { 2: { 21: 1 }, 9: { 1: 1 } }).ok).toBe(false);
  });

  it("ignores zero counts", () => {
    expect(priceItem(6000, [size], { 2: { 21: 1, 22: 0 } })).toMatchObject({ ok: true, unitPrice: 6000 });
  });
});
