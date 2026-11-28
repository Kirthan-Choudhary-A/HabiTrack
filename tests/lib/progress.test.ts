import { describe, expect, it } from "vitest";
import type { Checkin, Goal } from "../../src/db/schema";
import { addDays } from "../../src/lib/dates";
import {
  activeOn, dayNumber, goalPercent, groupPercent, isCompleted, missedDates, streak, tickedCount,
} from "../../src/lib/progress";

const goal = (o: Partial<Goal> = {}): Goal => ({
  id: "g", category_id: "c", name: "G", start_date: "2026-11-09", target_days: 90, reminder_time: null,
  status: "active", run_of: null, sort: 0, updated_at: "", deleted_at: null, ...o,
});
const tick = (date: string, goal_id = "g", done = true): Checkin => ({ goal_id, date, done, updated_at: "" });
const ticks = (from: string, n: number, goal_id = "g") =>
  Array.from({ length: n }, (_, i) => tick(addDays(from, i), goal_id));
const G = goal();

describe("dayNumber / completion", () => {
  it("counts days since start, 0 before start, capped at N", () => {
    expect(dayNumber(G, "2026-11-28")).toBe(20);
    expect(dayNumber(G, "2026-11-08")).toBe(0);
    expect(dayNumber(G, "2027-06-01")).toBe(90);
  });
  it("handles a 1-day goal", () => {
    const one = goal({ target_days: 1 });
    expect(dayNumber(one, "2026-11-09")).toBe(1);
    expect(isCompleted(one, "2026-11-09")).toBe(false);
    expect(isCompleted(one, "2026-11-10")).toBe(true);
    expect(goalPercent(one, [tick("2026-11-09")])).toBe(100);
  });
  it("activeOn needs active, not deleted, started and not completed", () => {
    expect(activeOn(G, "2026-11-28")).toBe(true);
    expect(activeOn(G, "2026-11-08")).toBe(false);
    expect(activeOn(goal({ status: "archived" }), "2026-11-28")).toBe(false);
    expect(activeOn(goal({ deleted_at: "x" }), "2026-11-28")).toBe(false);
    expect(activeOn(goal({ target_days: 5 }), "2026-11-28")).toBe(false);
  });
});

describe("percent and counts", () => {
  it("is ticked days divided by N", () => {
    expect(goalPercent(goal({ target_days: 30 }), ticks("2026-11-09", 12))).toBe(40);
  });
  it("ignores ticks outside the range and not-done ticks", () => {
    const cs = [tick("2026-11-01"), tick("2027-03-01"), tick("2026-11-10", "g", false)];
    expect(tickedCount(G, cs)).toBe(0);
    expect(goalPercent(G, cs)).toBe(0);
  });
});

describe("missed days and streak", () => {
  it("lists past range days without a tick, never today", () => {
    expect(missedDates(G, [tick("2026-11-09"), tick("2026-11-11")], "2026-11-12")).toEqual(["2026-11-10"]);
  });
  it("counts a streak ending yesterday while today is unticked", () => {
    expect(streak(G, ticks("2026-11-09", 19), "2026-11-28")).toBe(19);
  });
  it("includes today when ticked", () => {
    expect(streak(G, ticks("2026-11-09", 20), "2026-11-28")).toBe(20);
  });
  it("stops at a gap", () => {
    const cs = ticks("2026-11-09", 19).filter((c) => c.date !== "2026-11-25");
    expect(streak(G, cs, "2026-11-28")).toBe(2);
  });
});

describe("groupPercent", () => {
  const a = goal({ id: "a", target_days: 30 });
  const b = goal({ id: "b", target_days: 60 });
  const all = [...ticks("2026-11-09", 15, "a"), ...ticks("2026-11-09", 15, "b")];
  it("is 0 with no goals", () => expect(groupPercent([], [])).toBe(0));
  it("is total ticks over total N", () => expect(groupPercent([a, b], all)).toBe(33));
  it("excludes archived and deleted goals", () => {
    expect(groupPercent([a, goal({ ...b, status: "archived" })], all)).toBe(50);
    expect(groupPercent([a, goal({ ...b, deleted_at: "x" })], all)).toBe(50);
  });
});
