import { createHash } from "node:crypto";

function parseTlv(s: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    if (i + 4 > s.length) return null;
    const tag = s.slice(i, i + 2);
    const lenStr = s.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const val = s.slice(i + 4, i + 4 + len);
    if (val.length !== len) return null;
    out.set(tag, val);
    i += 4 + len;
  }
  return out;
}

/**
 * Normalises the QR printed on Thai bank transfer slips into a stable reference used to detect re-used slips.
 * Standard slip "mini QR": tag 00 = { 00: API id, 01: sending bank, 02: transaction ref }.
 * Anything else falls back to a hash of the raw text.
 */
export function slipRefFromPayload(payload: string): string {
  const raw = payload.trim();
  const top = parseTlv(raw);
  const inner = top?.get("00");
  if (inner) {
    const sub = parseTlv(inner);
    const bank = sub?.get("01");
    const ref = sub?.get("02");
    if (bank && ref) return `${bank}:${ref}`;
  }
  return `raw:${createHash("sha256").update(raw).digest("hex").slice(0, 32)}`;
}
