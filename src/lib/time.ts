import type { SellWindow } from "@/db/schema";

const BKK_OFFSET_MIN = 7 * 60;

/** Minutes since midnight in Asia/Bangkok. */
export function bangkokMinutes(d: Date): number {
  return (d.getUTCHours() * 60 + d.getUTCMinutes() + BKK_OFFSET_MIN) % (24 * 60);
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

export function isWithinSellWindows(windows: SellWindow[] | null | undefined, now = new Date()): boolean {
  if (!windows || windows.length === 0) return true;
  const m = bangkokMinutes(now);
  return windows.some(([a, b]) => {
    const s = toMin(a);
    const e = toMin(b);
    return s <= e ? m >= s && m < e : m >= s || m < e;
  });
}

export function isIdle(lastActivity: Date, idleHours: number, now = new Date()): boolean {
  return now.getTime() - lastActivity.getTime() > idleHours * 3600_000;
}

/** yyyy-mm-dd (Bangkok calendar day) -> UTC instants [start, end). */
export function bangkokDayRange(day: string) {
  const start = new Date(`${day}T00:00:00+07:00`);
  return { start, end: new Date(start.getTime() + 24 * 3600_000) };
}

export function bangkokToday(now = new Date()): string {
  return new Date(now.getTime() + BKK_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}
