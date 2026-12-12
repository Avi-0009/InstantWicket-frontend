import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProductHeading, ProductState } from "@/components/common/ProductUI";
import { fetchMatchesApi } from "@/hooks/useMatchQueries";
import { useOnline } from "@/hooks/useOnline";
import { usePageVisible } from "@/hooks/usePageVisible";
import { getInitials, getOvers } from "@/utils/helpers";
import { canScore, matchResult, matchTeams, statusLabel } from "@/lib/matchday";
import { useAuthStore } from "@/store/useAuthStore";
import type { MatchStatus } from "@/types/api";

const filters = [["all","All"],["ongoing","Live"],["completed","Completed"],["abandoned","Abandoned"]] as const;
const dates = new Intl.DateTimeFormat(undefined, { month:"short", day:"numeric", hour:"numeric", minute:"2-digit" });
export default function MatchesListPage() {
  const [filter, setFilter] = useState<MatchStatus | "all">("all");
  const [search, setSearch] = useState("");
  const user = useAuthStore((state) => state.isAuthenticated ? state.user : null);
  const online = useOnline();
  const visible = usePageVisible();
  const feed = useInfiniteQuery({
    queryKey: ["matches", "directory", filter],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => fetchMatchesApi(pageParam, 12, filter, signal),
    getNextPageParam: (page) => page.has_more ? page.page + 1 : undefined,
    staleTime: 20000,
    refetchInterval: (query) => online && visible && filter === "ongoing" && (query.state.data?.pages.length ?? 0) <= 1 ? 15000 : false,
  });
  const matches = [...new Map((feed.data?.pages ?? []).flatMap((page) => page.matches ?? []).map((row) => [row.id, row])).values()];
  const total = feed.data?.pages[0]?.total;
  const term = search.trim().toLocaleLowerCase();
  const shown = matches.filter((match) => !term || (match.team_a_name + " " + match.team_b_name).toLocaleLowerCase().includes(term));
  return <main className="product-page directory-page">
    <ProductHeading section="Watching" title="Matches" description="Live fixtures and recent results."/>
    <div className="fixture-tools"><nav className="product-segments" aria-label="Match status">{filters.map(([value,label]) => <button key={value} type="button" aria-pressed={value === filter} onClick={() => setFilter(value)}>{label}</button>)}</nav>
      <label className="directory-search"><Search size={16} aria-hidden="true"/><input className="product-search" placeholder="Search loaded matches" aria-label="Search loaded matches" value={search} onChange={(e) => setSearch(e.target.value)}/></label></div>
    <div className="directory-caption" role="status">{!online ? "Offline · Showing saved scores when available" : total === undefined ? "Fixture list" : matches.length + " of " + total + " matches loaded"}{term ? " · Search covers loaded results" : ""}</div>
    {!feed.data && feed.isPending ? <ProductState title={online ? "Loading matches" : "No saved matches"} busy={online}/> : feed.isError && !matches.length ? <ProductState title="Could not load matches" retry={() => void feed.refetch()}/> :
      !shown.length ? <ProductState title={term ? "No loaded matches found" : "No matches in this filter"} detail={term ? "Try another team name or load more results." : undefined}/> :
      <ul className="fixture-list">{shown.map((match) => {
        const ms = match.created_at ? Date.parse(match.created_at) : NaN;
        const state = statusLabel(match);
        const scoring = canScore(match, user?.id);
        return <li key={match.id} className="fixture-row">
          <div className="fixture-meta"><span data-live={state === "Live"}>{state}</span><small>{match.overs_limit} ov · {Number.isFinite(ms) ? dates.format(ms) : "Date unavailable"}</small></div>
          <Link className="fixture-match" to={"/match/" + match.id} aria-label={match.team_a_name + " vs " + match.team_b_name}>{matchTeams(match).map((team) => <span key={team.id}><i aria-hidden="true">{getInitials(team.name)}</i><strong>{team.name}</strong><b>{team.hasInnings && team.runs !== null ? team.runs + (team.wickets === null ? "" : "/" + team.wickets) : "—"}</b><small>{team.hasInnings && team.balls !== null ? getOvers(team.balls) + " ov" : ""}</small></span>)}</Link>
          <div className="fixture-end">{match.status === "completed" && <span>{matchResult(match)}</span>}<Link className="product-link" to={scoring ? "/matches/" + match.id + "/score" : "/match/" + match.id}>{scoring ? "Continue scoring" : "Match details"} <ArrowUpRight size={14}/></Link></div>
        </li>;
      })}</ul>}
    {feed.hasNextPage && <button className="product-button product-more" onClick={() => void feed.fetchNextPage()} disabled={feed.isFetchingNextPage || !online}>{feed.isFetchingNextPage ? "Loading matches…" : feed.isFetchNextPageError ? "Retry loading matches" : "Load more matches"}</button>}
  </main>;
}
