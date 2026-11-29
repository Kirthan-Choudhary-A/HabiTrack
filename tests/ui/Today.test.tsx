import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addGoal, addTodo, setCheckin, setDayNote, setNote, setTodoDone } from "../../src/db/repo";
import { Today } from "../../src/ui/Today";

const TODAY = "2026-11-28"; // a Saturday
const view = () => render(<MemoryRouter><Today today={TODAY} /></MemoryRouter>);

beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear(), db.daynotes.clear()]);
});
afterEach(cleanup);

describe("Today", () => {
  it("lists started goals under their category and ticks one for today", async () => {
    const c = await addCategory(db, "Health");
    await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
    await addGoal(db, { category_id: c.id, name: "Water", start_date: "2026-11-20", target_days: 30 });
    await addGoal(db, { category_id: c.id, name: "Future", start_date: "2026-12-05", target_days: 30 });
    view();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.queryByText("Future")).toBeNull();
    expect(screen.getByText("0 / 2 done")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Tick Gym" }));
    expect(await screen.findByText("1 / 2 done")).toBeTruthy();
    const ticks = await db.checkins.toArray();
    expect(ticks).toHaveLength(1);
    expect(ticks[0]).toMatchObject({ date: TODAY, done: true });
  });

  it("adds a to-do for the day being looked at", async () => {
    view();
    await userEvent.type(await screen.findByPlaceholderText("Add a to-do"), "Buy milk{Enter}");
    await waitFor(async () => expect((await db.todos.toArray()).find((t) => t.title === "Buy milk")?.date).toBe(TODAY));
  });

  it("to-dos stay on the day they were made for: an unfinished one is not carried into the next day", async () => {
    await addTodo(db, "hack", "2026-11-27"); // yesterday, never done
    await addTodo(db, "today thing", TODAY);
    view();
    expect(await screen.findByText("today thing")).toBeTruthy();
    expect(screen.queryByText("hack")).toBeNull(); // not carried into today
    expect(screen.queryByText(/from Fri/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Next day" }));
    await screen.findByLabelText("Note for the day");
    expect(screen.queryByText("hack")).toBeNull(); // nor into tomorrow
    expect(screen.queryByText("today thing")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Back to today" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous day" }));
    expect(await screen.findByText("hack")).toBeTruthy(); // still there, on its own day
  });


  it("does not flash the empty-state hint or 0 counts before the data has loaded", async () => {
    const c = await addCategory(db, "Health");
    await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
    view();
    expect(screen.queryByText(/No goals running/)).toBeNull(); // first paint, data not loaded yet
    expect(screen.queryByText("0 / 0 done")).toBeNull();
    expect(await screen.findByText("Gym")).toBeTruthy();
  });

  it("lets you write a note on a goal for today and keeps it when you tick", async () => {
    const c = await addCategory(db, "Studies");
    await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Note Gym" }));
    await userEvent.type(screen.getByLabelText("Note for Gym"), "Heaps: review sift-down");
    await userEvent.tab(); // leaving the box saves it
    await waitFor(async () => expect((await db.checkins.toArray())[0]).toMatchObject({ date: TODAY, note: "Heaps: review sift-down", done: false }));
    await userEvent.click(screen.getByRole("button", { name: "Tick Gym" }));
    await waitFor(async () => expect((await db.checkins.toArray())[0]).toMatchObject({ done: true, note: "Heaps: review sift-down" }));
  });

  it("lets you plan tomorrow: shows that day's goals, takes to-dos and notes for it, and blocks ticking until the day", async () => {
    const c = await addCategory(db, "Studies");
    await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
    await addGoal(db, { category_id: c.id, name: "New habit", start_date: "2026-11-29", target_days: 30 });
    view();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.queryByText("New habit")).toBeNull(); // starts tomorrow, not shown today

    await userEvent.click(screen.getByRole("button", { name: "Next day" }));
    expect(await screen.findByRole("heading", { name: /Tomorrow/ })).toBeTruthy();
    expect(screen.getByText("New habit")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tick Gym" }).hasAttribute("disabled")).toBe(true);

    await userEvent.type(screen.getByPlaceholderText("Add a to-do"), "Pack bag{Enter}");
    await waitFor(async () => expect((await db.todos.toArray()).find((t) => t.title === "Pack bag")?.date).toBe("2026-11-29"));

    await userEvent.click(screen.getByRole("button", { name: "Note Gym" }));
    await userEvent.type(screen.getByLabelText("Note for Gym"), "Bring shoes");
    await userEvent.tab();
    await waitFor(async () => expect((await db.checkins.get([(await db.goals.toArray()).find((g) => g.name === "Gym")!.id, "2026-11-29"]))).toMatchObject({ note: "Bring shoes", done: false }));

    await userEvent.click(screen.getByRole("button", { name: "Back to today" }));
    expect(await screen.findByRole("heading", { name: /Today/ })).toBeTruthy();
    expect(screen.queryByText("New habit")).toBeNull();
  });

  it("jumps to any date from the date box", async () => {
    view();
    const box = (await screen.findByLabelText("Date")) as HTMLInputElement;
    fireEvent.change(box, { target: { value: "2026-11-27" } });
    expect(await screen.findByRole("heading", { name: /Yesterday/ })).toBeTruthy();
  });

  it("has a note for the whole day, even with no goals, and keeps a separate one per day", async () => {
    view();
    const box = (await screen.findByLabelText("Note for the day")) as HTMLTextAreaElement;
    await userEvent.type(box, "Call the bank at 10");
    await userEvent.tab();
    await waitFor(async () => expect((await db.daynotes.get(TODAY))?.note).toBe("Call the bank at 10"));

    await userEvent.click(screen.getByRole("button", { name: "Next day" }));
    const tomorrow = (await screen.findByLabelText("Note for the day")) as HTMLTextAreaElement;
    expect(tomorrow.value).toBe("");
    await userEvent.type(tomorrow, "Pack the bag");
    await userEvent.tab();
    await waitFor(async () => expect((await db.daynotes.get("2026-11-29"))?.note).toBe("Pack the bag"));

    await userEvent.click(screen.getByRole("button", { name: "Back to today" }));
    expect(((await screen.findByLabelText("Note for the day")) as HTMLTextAreaElement).value).toBe("Call the bank at 10");
  });

  it("shows no 'No goals running' sentence or Add-one link when nothing is running", async () => {
    view();
    await screen.findByLabelText("Note for the day"); // the screen has loaded
    expect(screen.queryByText(/No goals running/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Add one" })).toBeNull();
  });

  it("does not show a reminder time on goals (reminders are automatic at the end of the day)", async () => {
    const c = await addCategory(db, "Health");
    const g = await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
    await db.goals.update(g.id, { reminder_time: "21:00" }); // data from before this change
    view();
    await screen.findByText("Gym");
    expect(screen.queryByText(/🔔/)).toBeNull();
    expect(screen.queryByText(/21:00/)).toBeNull();
  });

  it("a past day is view-only: it shows what was done, and nothing on it can be changed", async () => {
    const c = await addCategory(db, "Health");
    const g = await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-20", target_days: 60 });
    await setCheckin(db, g.id, "2026-11-27", true);
    await setNote(db, g.id, "2026-11-27", "Leg day");
    await setDayNote(db, "2026-11-27", "Busy day");
    await addTodo(db, "Pay rent", "2026-11-27");
    await addTodo(db, "Old item", "2026-11-25"); // unfinished from earlier: not part of that day
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Previous day" }));

    const box = await screen.findByRole("button", { name: "Tick Gym" });
    expect(box.hasAttribute("disabled")).toBe(true);
    expect(box.getAttribute("aria-pressed")).toBe("true"); // shows it was done
    await userEvent.click(box);
    expect((await db.checkins.get([g.id, "2026-11-27"]))!.done).toBe(true); // unchanged

    expect(screen.getByText("Leg day")).toBeTruthy(); // the goal's note is visible...
    expect(screen.queryByRole("button", { name: "Note Gym" })).toBeNull(); // ...but cannot be edited
    expect((screen.getByLabelText("Note for the day") as HTMLTextAreaElement).readOnly).toBe(true);
    expect(screen.getByText("view only")).toBeTruthy();

    expect(screen.getByText("Pay rent")).toBeTruthy();
    expect(screen.queryByText("Old item")).toBeNull();
    expect(screen.getByRole("button", { name: "Done Pay rent" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByPlaceholderText("Add a to-do")).toBeNull();
  });

  it("today itself stays fully editable", async () => {
    const c = await addCategory(db, "Health");
    await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-20", target_days: 60 });
    view();
    const box = await screen.findByRole("button", { name: "Tick Gym" });
    expect(box.hasAttribute("disabled")).toBe(false);
    expect(screen.getByPlaceholderText("Add a to-do")).toBeTruthy();
    expect(screen.queryByText("view only")).toBeNull();
  });

  it("uses one full column for the to-dos when no goals are running (no empty left half), two columns when there are goals", async () => {
    const { container, unmount } = view();
    await screen.findByLabelText("Note for the day");
    const cols = container.querySelector(".today-cols")!;
    expect(cols.classList.contains("single")).toBe(true);
    expect(cols.querySelectorAll(":scope > section")).toHaveLength(1); // only the to-do section, no empty goals section
    unmount();

    const c = await addCategory(db, "Health");
    await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
    const again = view();
    await screen.findByText("Gym");
    const cols2 = again.container.querySelector(".today-cols")!;
    expect(cols2.classList.contains("single")).toBe(false);
    expect(cols2.querySelectorAll(":scope > section")).toHaveLength(2);
  });
});
