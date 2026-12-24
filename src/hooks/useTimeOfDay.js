import { useEffect, useState } from "react";
import { partOfDay } from "../utils/today.js";

/** Buổi trong ngày ở Hà Nội; trang mở lâu thì tự đổi khi sang buổi khác. */
export function useTimeOfDay() {
  const [time, setTime] = useState(() => partOfDay());
  useEffect(() => {
    const timer = window.setInterval(() => setTime(partOfDay()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return time;
}
