import { describe, expect, it } from "vitest";
import { promptPayPayload } from "./promptpay";
import { slipRefFromPayload } from "./slip";
import { bangkokDayRange, isIdle, isWithinSellWindows } from "./time";
import { formatBaht } from "./money";

describe("promptPayPayload", () => {
  it("encodes amount in baht from satang", () => {
    const p = promptPayPayload("0812345678", 12350);
    expect(p).toContain("5406123.50");
    expect(p.startsWith("000201")).toBe(true);
  });
});

describe("slipRefFromPayload", () => {
  // Thai bank slip mini-QR: tag 00 { 00: api id, 01: bank code, 02: transaction ref }, 51: TH, 91: crc
  const slip = "0044" + "0006000001" + "0103004" + "0223014241113000000123ABCDE" + "5102TH" + "91049A3F";
  it("extracts bank + transaction ref", () => {
    expect(slipRefFromPayload(slip)).toBe("004:014241113000000123ABCDE");
  });
  it("falls back to a hash of the raw payload for unknown formats", () => {
    const a = slipRefFromPayload("hello-world");
    expect(a).toMatch(/^raw:[0-9a-f]{32}$/);
    expect(slipRefFromPayload("hello-world")).toBe(a);
  });
  it("trims whitespace", () => {
    expect(slipRefFromPayload(`  ${slip}\n`)).toBe("004:014241113000000123ABCDE");
  });
});

describe("time helpers", () => {
  it("sell windows use Bangkok time", () => {
    const at = (iso: string) => new Date(iso);
    const w: [string, string][] = [
      ["11:00", "14:00"],
      ["17:00", "24:00"],
    ];
    expect(isWithinSellWindows(null, at("2026-11-28T03:00:00Z"))).toBe(true);
    expect(isWithinSellWindows(w, at("2026-11-28T05:30:00Z"))).toBe(true); // 12:30 BKK
    expect(isWithinSellWindows(w, at("2026-11-28T08:00:00Z"))).toBe(false); // 15:00 BKK
    expect(isWithinSellWindows(w, at("2026-11-28T16:59:00Z"))).toBe(true); // 23:59 BKK
    expect(isWithinSellWindows(w, at("2026-11-28T17:30:00Z"))).toBe(false); // 00:30 BKK
  });
  it("isIdle", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    expect(isIdle(new Date("2026-11-28T05:00:00Z"), 4, now)).toBe(true);
    expect(isIdle(new Date("2026-11-28T07:00:00Z"), 4, now)).toBe(false);
  });
  it("bangkokDayRange", () => {
    const r = bangkokDayRange("2026-11-28");
    expect(r.start.toISOString()).toBe("2026-11-27T17:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-11-28T17:00:00.000Z");
  });
});

describe("formatBaht", () => {
  it("formats satang", () => {
    expect(formatBaht(7500)).toBe("75");
    expect(formatBaht(123450)).toBe("1,234.50");
  });
});
