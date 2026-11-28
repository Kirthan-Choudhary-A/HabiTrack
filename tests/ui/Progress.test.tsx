import "fake-indexeddb/auto";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addGoal, setCheckin } from "../../src/db/repo";
import { addDays } from "../../src/lib/dates";
import { Progress } from "../../src/ui/Progress";

const TODAY = "2026-11-28";
beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear()]);
});
afterEach(cleanup);

describe("Progress", () => {
  it("shows 0% (not NaN) with no goals", async () => {
    render(<Progress today={TODAY} />);
    expect(await screen.findByText("0%")).toBeTruthy();
    expect(screen.queryByText(/NaN/)).toBeNull();
  });
  it("shows per-goal percent and marks a finished goal DONE", async () => {
    const c = await addCategory(db, "Health");
    const running = await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-01", target_days: 30 });
    const finished = await addGoal(db, { category_id: c.id, name: "Read", start_date: "2026-10-01", target_days: 30 });
    for (let i = 0; i < 15; i++) {
      await setCheckin(db, running.id, addDays("2026-11-01", i), true);
      await setCheckin(db, finished.id, addDays("2026-10-01", i), true);
    }
    render(<Progress today={TODAY} />);
    expect(await screen.findByText("DONE 50%")).toBeTruthy();
    expect(screen.getByText("Gym")).toBeTruthy();
    expect(screen.getByText("Health")).toBeTruthy();
  });

  it("does not flash 0% before the data has loaded", async () => {
    const c = await addCategory(db, "Health");
    const g = await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-01", target_days: 30 });
    for (let i = 0; i < 15; i++) await setCheckin(db, g.id, addDays("2026-11-01", i), true);
    render(<Progress today={TODAY} />);
    expect(screen.queryByText("0%")).toBeNull();
    expect((await screen.findAllByText("50%")).length).toBeGreaterThan(0);
  });
});
