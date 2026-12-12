export type SportEvent = "4" | "6" | "WICKET" | "FREE_HIT";
type Board = {
  latest_delivery_id?: string | null;
  latest_delivery_seq?: number | null;
  previous_delivery_id?: string | null;
  latest_boundary?: number | null;
  latest_wicket?: boolean | null;
  latest_extra_type?: string | null;
  next_free_hit?: boolean | null;
  innings_id: string; legal_balls: number; current_score: number; wickets: number; recent_balls?: string[] | null };

export function freeHitFromRecent(deliveries: string[]) {
  for (const token of deliveries.slice().reverse()) {
    if (/NB/i.test(token)) return true;
    if (!/WD/i.test(token)) return false;
  }
  return false;
}
export function confirmedDeliveryEvents(batRuns: number, wicket: boolean, extra: string | undefined, alreadyFreeHit: boolean): SportEvent[] {
  const events: SportEvent[] = [];
  if (wicket) events.push("WICKET");
  else if (batRuns === 4 || batRuns === 6) events.push(batRuns === 4 ? "4" : "6");
  if (extra === "no_ball" && !alreadyFreeHit) events.push("FREE_HIT");
  return events;
}
export function spectatorDeliveryEvents(before: Board | null, after: Board): SportEvent[] {
  if (!before || before.innings_id !== after.innings_id) return [];
  if (after.latest_delivery_id !== undefined) {
    if (!after.latest_delivery_id || before.latest_delivery_id === undefined ||
        before.latest_delivery_id === after.latest_delivery_id ||
        (before.latest_delivery_id ?? null) !== after.previous_delivery_id ||
        (after.latest_delivery_seq ?? 0) <= (before.latest_delivery_seq ?? 0)) return [];
    return confirmedDeliveryEvents(after.latest_boundary ?? 0, after.latest_wicket ?? false,
      after.latest_extra_type ?? undefined, before.next_free_hit ?? freeHitFromRecent(before.recent_balls ?? []));
  }
  const previous = before.recent_balls ?? [];
  const current = after.recent_balls ?? [];
  const tail = current.at(-1)?.toUpperCase().trim();
  const legal = after.legal_balls - before.legal_balls;
  const runs = after.current_score - before.current_score;
  const wickets = after.wickets - before.wickets;
  if (!tail || legal < 0 || legal > 1 || wickets < 0 || wickets > 1 || runs < 0) return [];
  const grows = current.length === previous.length + 1;
  const rolls = previous.length === 15 && current.length === 15;
  if (!grows && !rolls) return [];
  const prefix = grows ? previous : previous.slice(1);
  if (!prefix.every((token, i) => token === current[i])) return [];
  if (wickets === 1 && /W$/.test(tail) && (!rolls || legal === 1)) return ["WICKET"];
  if (legal === 1 && wickets === 0 && runs === Number(tail) && (tail === "4" || tail === "6")) return [tail];
  if (grows && legal === 0 && /^\d*NB(?: W)?$/.test(tail) && !freeHitFromRecent(previous) && runs > 0) return ["FREE_HIT"];
  return [];
}
export function currentOverDeliveries(recent: string[], legalBalls: number) {
  const result: string[] = [];
  let legalInOver = legalBalls % 6;
  for (let i = recent.length - 1; i >= 0; i--) {
    const token = recent[i];
    if (!/WD|NB/i.test(token)) {
      if (!legalInOver) break;
      legalInOver--;
    }
    result.unshift(token);
  }
  return result;
}
