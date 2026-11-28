import { useEffect, useState } from "react";
import { localDate, type ISODate } from "./dates";

/** Today's local date, refreshed every minute so the app rolls over at midnight. */
export function useToday(): ISODate {
  const [today, setToday] = useState(localDate());
  useEffect(() => {
    const id = window.setInterval(() => setToday(localDate()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}
