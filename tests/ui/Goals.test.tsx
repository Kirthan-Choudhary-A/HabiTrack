import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/db/local";
import { Goals } from "../../src/ui/Goals";

const view = () => render(<MemoryRouter><Goals today="2026-11-28" /></MemoryRouter>);
beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear()]);
});
afterEach(cleanup);

describe("Goals form", () => {
  it("never shows an empty category dropdown: it says to create a category and blocks Add goal", async () => {
    view();
    expect(await screen.findByText("Create a category first")).toBeTruthy(); // the placeholder option
    expect(screen.getByRole("button", { name: "Add goal" }).hasAttribute("disabled")).toBe(true);
  });

  it("asks for the category before the goal, with no reminder-time field", async () => {
    view();
    const category = await screen.findByPlaceholderText("New category");
    const goal = screen.getByPlaceholderText("New goal");
    expect(category.compareDocumentPosition(goal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByLabelText("Reminder")).toBeNull();
  });

  it("labels the start date and length, and offers the new category once it exists", async () => {
    view();
    await userEvent.type(await screen.findByPlaceholderText("New category"), "Health{Enter}");
    expect(await screen.findByRole("option", { name: "Health" })).toBeTruthy();
    expect(screen.getByLabelText("Start date")).toBeTruthy();
    expect(screen.getByLabelText("Days")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add goal" }).hasAttribute("disabled")).toBe(false);
    await userEvent.type(screen.getByPlaceholderText("New goal"), "Gym");
    await userEvent.click(screen.getByRole("button", { name: "Add goal" }));
    await waitFor(async () => expect((await db.goals.toArray())[0]).toMatchObject({ name: "Gym", start_date: "2026-11-28", target_days: 30, reminder_time: null }));
  });

  it("starts the new goal on the day passed in the link (planning from another day)", async () => {
    render(<MemoryRouter initialEntries={["/goals?start=2026-11-29"]}><Goals today="2026-11-28" /></MemoryRouter>);
    expect(((await screen.findByLabelText("Start date")) as HTMLInputElement).value).toBe("2026-11-29");
  });
});
