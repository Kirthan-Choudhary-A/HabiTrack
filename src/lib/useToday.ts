import { useEffect, useState } from "react";
import { localDate, type ISODate } from "./dates";

/** Today's local date. Re-checked every minute, and right away when the window is shown or focused again (e.g. after the computer slept past midnight). */
export function useToday(): ISODate {
  const [today, setToday] = useState(localDate());
  useEffect(() => {
    const refresh = () => setToday(localDate());
    const id = window.setInterval(refresh, 60_000);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return today;
}
