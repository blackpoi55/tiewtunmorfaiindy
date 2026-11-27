/** All money is stored as integer satang (1 baht = 100 satang). */
export const toSatang = (baht: number) => Math.round(baht * 100);
export const toBaht = (satang: number) => satang / 100;

export function formatBaht(satang: number): string {
  const baht = satang / 100;
  const whole = Number.isInteger(baht);
  return baht.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}
