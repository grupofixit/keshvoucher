"use client";
import { useEffect, useRef, useState } from "react";

export const useCountdown = (deadline) => {
  const [time, setTime] = useState("");
  const intervalRef = useRef(null);
  const lastValueRef = useRef("");

  useEffect(() => {
    if (!deadline) return;

    const safeDeadline = deadline.replace(" ", "T");
    const deadlineTime = new Date(safeDeadline).getTime();

    if (isNaN(deadlineTime)) return;

    const updateCountdown = () => {
      const now = Date.now();
      const diff = deadlineTime - now;

      let formatted;

      if (diff <= 0) {
        formatted = "00m 00s";
        clearInterval(intervalRef.current);
      } else {
        const totalMinutes = Math.floor(diff / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        formatted = `${String(totalMinutes).padStart(2, "0")}m ${String(
          seconds,
        ).padStart(2, "0")}s`;
      }

      // ✅ Only update if value actually changed
      if (lastValueRef.current !== formatted) {
        lastValueRef.current = formatted;
        setTime(formatted);
      }
    };

    updateCountdown(); // run immediately

    intervalRef.current = setInterval(updateCountdown, 1000);

    return () => clearInterval(intervalRef.current);
  }, [deadline]);

  return time;
};
