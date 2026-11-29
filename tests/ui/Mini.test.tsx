import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addGoal, addTodo } from "../../src/db/repo";
import { Mini } from "../../src/ui/Mini";

const TODAY = "2026-11-28";
beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear()]);
  const c = await addCategory(db, "Health");
  await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
  await addGoal(db, { category_id: c.id, name: "Water", start_date: "2026-11-20", target_days: 30 });
});
afterEach(cleanup);

describe("Mini", () => {
  it("shows today's goals compactly with no navigation, and ticks one", async () => {
    render(<Mini today={TODAY} />);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.getByText("0 / 2")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Tick Gym" }));
    expect(await screen.findByText("1 / 2")).toBeTruthy();
    expect((await db.checkins.toArray())[0]).toMatchObject({ date: TODAY, done: true });
  });

  it("lists only today's to-dos (yesterday's unfinished one is not carried over) and adds a new one", async () => {
    await addTodo(db, "Email sir", "2026-11-27");
    await addTodo(db, "Call bank", TODAY);
    render(<Mini today={TODAY} />);
    expect(await screen.findByText("Call bank")).toBeTruthy();
    expect(screen.queryByText("Email sir")).toBeNull();
    expect(screen.queryByText(/from Fri/)).toBeNull();
    await userEvent.type(screen.getByPlaceholderText("Add a to-do"), "Buy milk{Enter}");
    await waitFor(async () => expect((await db.todos.toArray()).some((t) => t.title === "Buy milk" && t.date === TODAY)).toBe(true));
  });

  it("renders nothing but a shell until the data has loaded (no 0 / 0 flash)", async () => {
    render(<Mini today={TODAY} />);
    expect(screen.queryByText("0 / 0")).toBeNull();
    expect(await screen.findByText("Gym")).toBeTruthy();
  });

  it("shows no 'No goals running' sentence when nothing is running", async () => {
    await db.goals.clear();
    render(<Mini today={TODAY} />);
    await screen.findByText("To-do 0/0");
    expect(screen.queryByText(/No goals running/)).toBeNull();
  });
});
