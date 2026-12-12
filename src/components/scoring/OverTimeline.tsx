import { useEffect, useRef } from "react";
export default function OverTimeline({ recentBalls }: { recentBalls: string[] }) {
  const scroller = useRef<HTMLOListElement>(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [recentBalls]);
  if (!recentBalls.length) return <p className="delivery-empty">No deliveries in this over yet.</p>;
  return <ol ref={scroller} className="delivery-strip" aria-label="Recorded delivery outcomes">
    {recentBalls.map((ball, index) => {
      const wicket = /W$/i.test(ball);
      const wide = /WD/i.test(ball);
      const noBall = /NB/i.test(ball);
      const kind = wicket ? "wicket" : wide || noBall ? "illegal" : ["4", "6"].includes(ball) ? "boundary" : "legal";
      return <li key={index} data-kind={kind} aria-label={wide || noBall ? ball + (wide ? " wide" : " no ball") + (wicket ? ", wicket" : "") : wicket ? ball + ", wicket" : ball === "0" ? "Dot ball" : ball}>{ball === "0" ? "•" : ball}</li>;
    })}
  </ol>;
}
