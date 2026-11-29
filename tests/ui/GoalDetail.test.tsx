import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addGoal, setCheckin } from "../../src/db/repo";
import { GoalDetail } from "../../src/ui/GoalDetail";

const TODAY = "2026-11-28";
let goalId = "";
const view = () =>
  render(
    <MemoryRouter initialEntries={[`/goals/${goalId}`]}>
      <Routes><Route path="/goals/:id" element={<GoalDetail today={TODAY} />} /><Route path="/goals" element={<div>goals list page</div>} /></Routes>
    </MemoryRouter>,
  );

beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear()]);
  const c = await addCategory(db, "Studies");
  const g = await addGoal(db, { category_id: c.id, name: "DSA", start_date: "2026-11-24", target_days: 30 });
  goalId = g.id;
  await setCheckin(db, g.id, "2026-11-24", true);
});
afterEach(cleanup);

describe("GoalDetail", () => {
  it("shows percent and day count", async () => {
    view();
    expect(await screen.findByText("3%")).toBeTruthy(); // 1 of 30
    expect(screen.getByText(/Day 5 of 30/)).toBeTruthy();
  });
  it("only lets you change today's cell: past days are locked and future days are not available", async () => {
    view();
    await screen.findByText("DSA", { selector: "h1" });
    expect(screen.queryByRole("button", { name: "Day 2 2026-11-25" })).toBeNull(); // a past day
    expect(screen.queryByRole("button", { name: "Day 10 2026-12-03" })).toBeNull(); // a future day
    await userEvent.click(screen.getByRole("button", { name: "Day 5 2026-11-28" })); // today
    expect(await screen.findByText("7%")).toBeTruthy(); // 2 of 30
  });
  it("rejects extending to a target that is not larger, accepts a larger one", async () => {
    view();
    const input = await screen.findByLabelText("New target (days)");
    await userEvent.clear(input);
    await userEvent.type(input, "30");
    await userEvent.click(screen.getByRole("button", { name: "Extend" }));
    expect(await screen.findByText(/must be above 30/)).toBeTruthy();
    await userEvent.clear(input);
    await userEvent.type(input, "45");
    await userEvent.click(screen.getByRole("button", { name: "Extend" }));
    expect(await screen.findByText(/of 45/)).toBeTruthy();
  });

  it("can extend a completed goal, which makes it run again", async () => {
    await db.goals.update(goalId, { start_date: "2026-10-01" });
    view();
    expect(await screen.findByText(/completed/)).toBeTruthy();
    const input = await screen.findByLabelText("New target (days)");
    await userEvent.type(input, "60");
    await userEvent.click(screen.getByRole("button", { name: "Extend" }));
    expect(await screen.findByText(/of 60/)).toBeTruthy();
    expect(screen.queryByText(/completed/)).toBeNull();
  });
  it("lets you rename the goal", async () => {
    view();
    const name = await screen.findByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Graphs practice");
    await userEvent.tab();
    await waitFor(async () => expect((await db.goals.get(goalId))!.name).toBe("Graphs practice"));
  });

  it("does not flash 'not found' while the goal is loading", async () => {
    view();
    expect(screen.queryByText(/Goal not found/)).toBeNull();
    expect(await screen.findByText("DSA", { selector: "h1" })).toBeTruthy();
  });
  it("shows 'not found' for an unknown goal once loaded", async () => {
    goalId = "does-not-exist";
    view();
    expect(await screen.findByText(/Goal not found/)).toBeTruthy();
  });


  it("deletes the goal after confirming and returns to the goals list; cancel keeps it", async () => {
    view();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await userEvent.click(await screen.findByRole("button", { name: "Delete goal" }));
    expect((await db.goals.get(goalId))!.deleted_at).toBeNull();
    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "Delete goal" }));
    expect(await screen.findByText("goals list page")).toBeTruthy();
    expect((await db.goals.get(goalId))!.deleted_at).not.toBeNull();
    confirm.mockRestore();
  });
  it("treats a deleted goal's page as not found", async () => {
    await db.goals.update(goalId, { deleted_at: "2026-11-28T10:00:00.000Z" });
    view();
    expect(await screen.findByText(/Goal not found/)).toBeTruthy();
  });

  it("has no colour legend line, no notes section and no reminder-time field", async () => {
    view();
    await screen.findByText("DSA", { selector: "h1" });
    expect(screen.queryByText(/green = ticked/)).toBeNull();
    expect(screen.queryByText(/Tap a past or today cell/)).toBeNull();
    expect(screen.queryByLabelText("Note for today")).toBeNull();
    expect(screen.queryByText("Notes")).toBeNull();
    expect(screen.queryByLabelText("Reminder")).toBeNull();
  });
});
