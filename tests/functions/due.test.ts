import { describe, expect, it } from "vitest";
import { dueReminders, END_OF_DAY } from "../../supabase/functions/_shared/due";

const goal = (o: Record<string, unknown> = {}) => ({
  id: "g", category_id: "c", name: "Gym", start_date: "2026-11-20", target_days: 30, reminder_time: null,
  status: "active" as const, run_of: null, sort: 0, updated_at: "", deleted_at: null, ...o,
});
const TZ = "Asia/Kolkata"; // UTC+5:30, so 21:00 local = 15:30Z
const due = (o: { now: string; goals?: any[]; checkins?: any[] }) =>
  dueReminders({ goals: o.goals ?? [goal()], checkins: o.checkins ?? [], now: new Date(o.now), timeZone: TZ, windowMinutes: 5 });

describe("dueReminders (automatic end-of-day reminder)", () => {
  it("the end of the day is 21:00", () => expect(END_OF_DAY).toBe("21:00"));

  it("fires just after 21:00 local for a goal not ticked today, with no per-goal time needed", () => {
    expect(due({ now: "2026-11-28T15:31:00Z" })).toHaveLength(1); // 21:01 IST
  });
  it("does not fire before 21:00 or after the window", () => {
    expect(due({ now: "2026-11-28T15:29:00Z" })).toHaveLength(0); // 20:59
    expect(due({ now: "2026-11-28T15:40:00Z" })).toHaveLength(0); // 21:10
  });
  it("ignores any old per-goal reminder_time: it is the same fixed time for every goal", () => {
    const old = goal({ reminder_time: "07:00" });
    expect(due({ now: "2026-11-28T15:31:00Z", goals: [old] })).toHaveLength(1);
    expect(due({ now: "2026-11-28T01:31:00Z", goals: [old] })).toHaveLength(0); // 07:01 IST
  });
  it("does not fire for goals already ticked today, but does if only an earlier day was ticked", () => {
    const today = [{ goal_id: "g", date: "2026-11-28", done: true, updated_at: "" }];
    const earlier = [{ goal_id: "g", date: "2026-11-27", done: true, updated_at: "" }];
    expect(due({ now: "2026-11-28T15:31:00Z", checkins: today })).toHaveLength(0);
    expect(due({ now: "2026-11-28T15:31:00Z", checkins: earlier })).toHaveLength(1);
  });
  it("returns only the unticked goals when several are running", () => {
    const goals = [goal({ id: "a", name: "A" }), goal({ id: "b", name: "B" })];
    const ticks = [{ goal_id: "a", date: "2026-11-28", done: true, updated_at: "" }];
    expect(due({ now: "2026-11-28T15:31:00Z", goals, checkins: ticks }).map((g) => g.id)).toEqual(["b"]);
  });
  it("skips completed, archived, deleted and not-yet-started goals", () => {
    const now = "2026-11-28T15:31:00Z";
    expect(due({ now, goals: [goal({ target_days: 5 })] })).toHaveLength(0);
    expect(due({ now, goals: [goal({ status: "archived" })] })).toHaveLength(0);
    expect(due({ now, goals: [goal({ deleted_at: "x" })] })).toHaveLength(0);
    expect(due({ now, goals: [goal({ start_date: "2026-12-05" })] })).toHaveLength(0);
  });
  it("uses the user's local date, not UTC, when they differ", () => {
    // 21:01 in New York is already the next day in UTC
    const g = goal({ start_date: "2026-11-28" });
    const r = dueReminders({ goals: [g], checkins: [], now: new Date("2026-11-29T02:01:00Z"), timeZone: "America/New_York", windowMinutes: 5 });
    expect(r).toHaveLength(1);
  });
});
