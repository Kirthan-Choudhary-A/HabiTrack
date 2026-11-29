import type { ISODate } from "../lib/dates";

export interface Category {
  id: string;
  name: string;
  sort: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface Goal {
  id: string;
  category_id: string;
  name: string;
  start_date: ISODate;
  target_days: number;
  reminder_time: string | null; // unused: reminders are automatic at the end of the day (kept so old data still loads)
  status: "active" | "archived";
  run_of: string | null;
  sort: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface Checkin {
  goal_id: string;
  date: ISODate;
  done: boolean;
  note?: string; // free text for that goal on that day
  updated_at: string;
}

export interface Todo {
  id: string;
  title: string;
  date: ISODate;
  done: boolean;
  updated_at: string;
  deleted_at: string | null;
}

/** A free-text note for a whole day (not tied to a goal). */
export interface DayNote {
  date: ISODate;
  note: string;
  updated_at: string;
}
