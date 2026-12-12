import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ProductHeading, ProductState } from "@/components/common/ProductUI";
import { useDebounce } from "@/hooks/useDebounce";
import { useOnline } from "@/hooks/useOnline";
import { useAllPlayerStats, useSearchPlayerStats } from "@/hooks/usePlayerQueries";
import { recorded } from "@/lib/playerRecords";
import { getInitials } from "@/utils/helpers";

const pageSize = 12;
export default function PlayerListPage() {
  const [input, setInput] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("career_runs");
  const query = useDebounce(input.trim(), 300);
  const all = useAllPlayerStats(!query);
  const search = useSearchPlayerStats(query, true);
  const current = query ? search : all;
  const online = useOnline();
  const rows = [...(current.data ?? [])].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    const aSort = sort === "career_wickets" ? a.career_wickets : a.career_runs;
    const bSort = sort === "career_wickets" ? b.career_wickets : b.career_runs;
    return (bSort ?? -1) - (aSort ?? -1) || a.name.localeCompare(b.name);
  });
  const max = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, max);
  return <main className="product-page directory-page">
    <ProductHeading section="Playing" title="Players" description="Discover cricket profiles and recorded career figures."/>
    <div className="fixture-tools"><label className="directory-search"><Search size={16} aria-hidden="true"/><input className="product-search" type="search" placeholder="Find a player by name" aria-label="Find a player by name" value={input} maxLength={60} onChange={(e) => {setInput(e.target.value);setPage(1);}}/></label>
    <select className="product-search directory-sort" aria-label="Sort players" value={sort} onChange={(e) => {setSort(e.target.value);setPage(1);}}><option value="career_runs">Most runs</option><option value="career_wickets">Most wickets</option><option value="name">Name A–Z</option></select></div>
    <div className="directory-caption" role="status">{!online ? "Offline · Showing saved players when available" : query ? "Name search · Up to 10 results from the server" : "Career directory"}</div>
    {current.isPending ? <ProductState title={online ? "Loading players" : "No saved players"} busy={online}/> : current.isError ? <ProductState title="Players unavailable" retry={() => void current.refetch()}/> :
    !rows.length ? <ProductState title={query ? "No players found" : "No players recorded"} detail={query ? "Try a different name." : undefined}/> :
    <ul className="player-directory">{rows.slice((currentPage-1)*pageSize,currentPage*pageSize).map((row) => {
      const styles = "id" in row ? [row.batting_style,row.bowling_style].filter(Boolean).join(" · ") : "";
      return <li key={"id" in row ? row.id : row.player_id}><Link to={"/player_stats/" + ("id" in row ? row.id : row.player_id)}>
        <span className="broadcast-mark" aria-hidden="true">{getInitials(row.name)}</span><span className="player-directory-name"><strong>{row.name}</strong>{styles && <small>{styles}</small>}</span>
        <dl><div><dt>Runs</dt><dd>{recorded(row.career_runs)}</dd></div><div><dt>Wkts</dt><dd>{recorded(row.career_wickets)}</dd></div>{("career_matches" in row) && <div><dt>Mat</dt><dd>{recorded(row.career_matches)}</dd></div>}</dl><ArrowUpRight size={15} aria-hidden="true"/>
      </Link></li>;
    })}</ul>}
    {max > 1 && <nav className="product-actions directory-pagination" aria-label="Player pages"><button className="product-button" disabled={currentPage === 1} onClick={() => setPage(currentPage-1)}>Previous</button><span>Page {currentPage} of {max}</span><button className="product-button" disabled={currentPage === max} onClick={() => setPage(currentPage+1)}>Next</button></nav>}
  </main>;
}
