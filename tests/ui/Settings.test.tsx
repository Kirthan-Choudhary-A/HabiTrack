import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addTodo } from "../../src/db/repo";
import { Settings } from "../../src/ui/Settings";

beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear(), db.daynotes.clear()]);
  await addCategory(db, "Health");
  await addTodo(db, "hack", "2026-11-28");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Settings: Reset all data", () => {
  it("does nothing if you cancel the confirmation", async () => {
    const remote = { pull: vi.fn(), push: vi.fn(), clear: vi.fn(async () => {}) };
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Settings session={null} sync={() => {}} status="idle" remote={remote} />);
    await userEvent.click(screen.getByRole("button", { name: "Reset all data" }));
    expect(remote.clear).not.toHaveBeenCalled();
    expect(await db.todos.count()).toBe(1);
  });

  it("clears this device and the cloud after you confirm, and says so", async () => {
    const remote = { pull: vi.fn(), push: vi.fn(), clear: vi.fn(async () => {}) };
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Settings session={null} sync={() => {}} status="idle" remote={remote} />);
    await userEvent.click(screen.getByRole("button", { name: "Reset all data" }));
    expect(confirm.mock.calls[0][0]).toMatch(/cannot be undone/i);
    await waitFor(async () => expect(await db.todos.count()).toBe(0));
    expect(await db.categories.count()).toBe(0);
    expect(remote.clear).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Everything was cleared/)).toBeTruthy();
  });

  it("works without a cloud connection too, and reports a cloud failure without losing local data", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const bad = { pull: vi.fn(), push: vi.fn(), clear: vi.fn(async () => { throw new Error("no network"); }) };
    render(<Settings session={null} sync={() => {}} status="idle" remote={bad} />);
    await userEvent.click(screen.getByRole("button", { name: "Reset all data" }));
    expect(await screen.findByText(/could not clear the cloud copy/i)).toBeTruthy();
    expect(await db.todos.count()).toBe(1);
  });
});
