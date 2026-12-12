import { useEffect, useSyncExternalStore } from "react";
import type { SportEvent } from "@/lib/sportEvents";
import "@/styles/sport-motion.css";

const labels = {
  "4": ["Four", "Boundary"],
  "6": ["Six", "Maximum"],
  WICKET: ["Wicket", "Dismissal"],
  FREE_HIT: ["Free hit", "Next delivery"],
} as const;

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (callback: () => void) => {
  const preference = window.matchMedia(query);
  preference.addEventListener("change", callback);
  return () => preference.removeEventListener("change", callback);
};
const prefersReducedMotion = () => window.matchMedia(query).matches;

export function FullScreenEvent({ event, onComplete }: { event?: { id: number; type: SportEvent }; onComplete: () => void }) {
  const reduced = useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(onComplete, reduced ? 680 : 1040);
    return () => window.clearTimeout(timer);
  }, [event, onComplete, reduced]);
  if (!event) return null;
  const [label, detail] = labels[event.type];
  return <aside className="sport-event" data-event={event.type} data-reduced={!!reduced} key={event.id} aria-live="polite" role="status">
    <div className="sport-event-art" aria-hidden="true">
      {event.type === "4" && <><i className="sport-stripe"/><b>4</b></>}
      {event.type === "6" && <><i className="sport-rings"/><b>6</b></>}
      {event.type === "WICKET" && <svg viewBox="0 0 140 96" fill="none"><path d="M53 26v57m17-57v57m17-57v57" stroke="currentColor" strokeWidth="6" strokeLinecap="round"/><path className="sport-bail" d="m50 23 18-7m8 3 16-8" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/><circle className="sport-ball" cx="38" cy="58" r="8" fill="currentColor"/></svg>}
      {event.type === "FREE_HIT" && <i className="sport-pitch"/>}
    </div>
    <div className="sport-event-copy"><strong>{label}</strong><small>{detail}</small></div>
  </aside>;
}
