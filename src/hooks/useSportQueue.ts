import { useCallback, useRef, useState } from "react";
import type { SportEvent } from "@/lib/sportEvents";

export function useSportQueue() {
  const next = useRef(0);
  const [queue, setQueue] = useState<{ id: number; type: SportEvent }[]>([]);
  const enqueue = useCallback((types: SportEvent[]) => {
    if (!types.length) return;
    const entries = types.map((type) => ({ id: next.current++, type }));
    setQueue((current) => [...current, ...entries].slice(0, 8));
  }, []);
  const advance = useCallback(() => setQueue((current) => current.slice(1)), []);
  return { event: queue[0], enqueue, advance };
}
