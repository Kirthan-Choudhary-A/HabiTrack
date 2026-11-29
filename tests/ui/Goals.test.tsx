import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addGoal } from "../../src/db/repo";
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

  async function seed() {
    const health = await addCategory(db, "Health");
    const studies = await addCategory(db, "Studies");
    const mk = (cat: string, name: string) => addGoal(db, { category_id: cat, name, start_date: "2026-11-20", target_days: 30 });
    await mk(health.id, "Gym");
    await mk(health.id, "Water");
    await mk(studies.id, "DSA");
  }

  it("has a view per category: pick a category tab to see only its goals, All to see everything", async () => {
    await seed();
    view();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.getByText("DSA")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Studies" }));
    expect(screen.getByText("DSA")).toBeTruthy();
    expect(screen.queryByText("Gym")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Health" }));
    expect(screen.getByText("Gym")).toBeTruthy();
    expect(screen.getByText("Water")).toBeTruthy();
    expect(screen.queryByText("DSA")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText("DSA")).toBeTruthy();
    expect(screen.getByText("Gym")).toBeTruthy();
  });

  it("new goals start in the category whose view is open", async () => {
    await seed();
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Studies" }));
    expect(((screen.getByLabelText("Category") as HTMLSelectElement).selectedOptions[0]).text).toBe("Studies");
  });

  it("deletes a goal after confirming, and keeps it if you cancel", async () => {
    await seed();
    view();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Gym" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByText("Gym")).toBeTruthy();

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "Delete Gym" }));
    await waitFor(() => expect(screen.queryByText("Gym")).toBeNull());
    expect((await db.goals.toArray()).find((g) => g.name === "Gym")!.deleted_at).not.toBeNull();
    expect(screen.getByText("Water")).toBeTruthy();
    confirm.mockRestore();
  });

  it("deletes a whole category with its goals after confirming", async () => {
    await seed();
    view();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(await screen.findByRole("button", { name: "Delete category Health" }));
    await waitFor(() => expect(screen.queryByText("Gym")).toBeNull());
    expect(screen.queryByText("Water")).toBeNull();
    expect(screen.getByText("DSA")).toBeTruthy();
    vi.restoreAllMocks();
  });
});
