import { useEffect, useState } from "react";

/**
 * Tracks whether the tab is currently in the foreground.
 *
 * Used to gate `refetchInterval` on the polling queries. Without it the live
 * scoreboard, scorecard and match queries kept firing every few seconds while
 * the phone was in a pocket, which is the app's main source of idle traffic
 * and battery drain.
 */
export const usePageVisible = (): boolean => {
  const [isVisible, setIsVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );

  useEffect(() => {
    const onChange = () => setIsVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return isVisible;
};
