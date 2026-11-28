export type ISODate = string; // "YYYY-MM-DD", the device's local date

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
// UTC math so a DST change can never shift a result.
const toUtc = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

export function localDate(d: Date = new Date()): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(d: ISODate, n: number): ISODate {
  const t = new Date(toUtc(d) + n * DAY_MS);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** b − a in whole days */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** "Fri" for 2026-11-27 */
export const weekdayShort = (d: ISODate): string => new Date(`${d}T12:00:00`).toLocaleDateString("en", { weekday: "short" });
