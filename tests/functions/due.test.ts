import { describe, expect, it } from "vitest";
import { dueReminders } from "../../supabase/functions/_shared/due";

const goal = (o: Record<string, unknown> = {}) => ({
  id: "g", category_id: "c", name: "Gym", start_date: "2026-11-20", target_days: 30, reminder_time: "21:00",
  status: "active" as const, run_of: null, sort: 0, updated_at: "", deleted_at: null, ...o,
});
const at = (iso: string) => new Date(iso);
const TZ = "Asia/Kolkata"; // UTC+5:30, so 21:00 local = 15:30Z
const due = (o: { now: string; goals?: any[]; checkins?: any[] }) =>
  dueReminders({ goals: o.goals ?? [goal()], checkins: o.checkins ?? [], now: at(o.now), timeZone: TZ, windowMinutes: 5 });

describe("dueReminders", () => {
  it("fires just after the reminder time, inside the window", () => {
    expect(due({ now: "2026-11-28T15:31:00Z" })).toHaveLength(1); // 21:01 IST
  });
  it("does not fire before the time or after the window", () => {
    expect(due({ now: "2026-11-28T15:29:00Z" })).toHaveLength(0); // 20:59
    expect(due({ now: "2026-11-28T15:40:00Z" })).toHaveLength(0); // 21:10
  });
  it("does not fire when today is already ticked", () => {
    const done = [{ goal_id: "g", date: "2026-11-28", done: true, updated_at: "" }];
    expect(due({ now: "2026-11-28T15:31:00Z", checkins: done })).toHaveLength(0);
  });
  it("fires if only an earlier day was ticked", () => {
    const old = [{ goal_id: "g", date: "2026-11-27", done: true, updated_at: "" }];
    expect(due({ now: "2026-11-28T15:31:00Z", checkins: old })).toHaveLength(1);
  });
  it("skips goals with no reminder, completed, archived or not yet started", () => {
    const now = "2026-11-28T15:31:00Z";
    expect(due({ now, goals: [goal({ reminder_time: null })] })).toHaveLength(0);
    expect(due({ now, goals: [goal({ target_days: 5 })] })).toHaveLength(0);
    expect(due({ now, goals: [goal({ status: "archived" })] })).toHaveLength(0);
    expect(due({ now, goals: [goal({ start_date: "2026-12-05" })] })).toHaveLength(0);
  });
  it("uses the user's local date, not UTC, when they differ", () => {
    // 2026-11-28 23:30Z is already 2026-11-29 05:00 IST; reminder 05:00 on local date 11-29
    const g = goal({ reminder_time: "05:00", start_date: "2026-11-29" });
    expect(due({ now: "2026-11-28T23:31:00Z", goals: [g] })).toHaveLength(1);
  });
});
