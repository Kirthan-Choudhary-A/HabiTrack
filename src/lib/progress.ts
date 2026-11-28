import type { Checkin, Goal } from "../db/schema";
import { addDays, daysBetween, type ISODate } from "./dates";

type G = Pick<Goal, "start_date" | "target_days">;
const endDate = (g: G): ISODate => addDays(g.start_date, g.target_days - 1);
const inRange = (g: G, d: ISODate) => d >= g.start_date && d <= endDate(g);
const doneDates = (g: G, checkins: Checkin[]) =>
  new Set(checkins.filter((c) => c.done && inRange(g, c.date)).map((c) => c.date));

/** 0 before the start date, capped at target_days after the end. */
export function dayNumber(g: G, today: ISODate): number {
  if (today < g.start_date) return 0;
  return Math.min(daysBetween(g.start_date, today) + 1, g.target_days);
}

export const isCompleted = (g: G, today: ISODate): boolean => today > endDate(g);

export const activeOn = (g: Goal, today: ISODate): boolean =>
  g.status === "active" && !g.deleted_at && today >= g.start_date && !isCompleted(g, today);

export const tickedCount = (g: G, checkins: Checkin[]): number => doneDates(g, checkins).size;

export function missedDates(g: G, checkins: Checkin[], today: ISODate): ISODate[] {
  const done = doneDates(g, checkins);
  const last = today <= endDate(g) ? addDays(today, -1) : endDate(g);
  const out: ISODate[] = [];
  for (let d = g.start_date; d <= last; d = addDays(d, 1)) if (!done.has(d)) out.push(d);
  return out;
}

export const goalPercent = (g: G, checkins: Checkin[]): number =>
  Math.round((tickedCount(g, checkins) / g.target_days) * 100);

export function streak(g: G, checkins: Checkin[], today: ISODate): number {
  const done = doneDates(g, checkins);
  let d = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Total ticks ÷ total N over non-archived, non-deleted goals; 0 when there are none. */
export function groupPercent(goals: Goal[], checkins: Checkin[]): number {
  const live = goals.filter((g) => g.status === "active" && !g.deleted_at);
  const total = live.reduce((s, g) => s + g.target_days, 0);
  if (!total) return 0;
  const ticks = live.reduce((s, g) => s + tickedCount(g, checkins.filter((c) => c.goal_id === g.id)), 0);
  return Math.round((ticks / total) * 100);
}
