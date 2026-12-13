import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import { ChevronLeft, ChevronRight, Play, Search, Users } from "lucide-react";
import { ProductHeading, ProductState } from "@/components/common/ProductUI";
import { api } from "@/Api/Auth";
import { useAuthStore } from "@/store/useAuthStore";
import { useDebounce } from "@/hooks/useDebounce";
import { useAddGuest } from "@/hooks/usePlayerQueries";
import { useCreateMatch } from "@/hooks/useMatchMutations";
import { notify } from "@/lib/notifications";
import type { PlayerSearchResult } from "@/types/api";

type Side = "A" | "B";
type Format = "T10" | "T20" | "ODI" | "Custom";
type Player = { id: string; name: string; userId?: string };
type Squad = { name: string; players: Player[]; captain: string; keeper: string };
type Draft = {
  step: number; format: Format; custom: string; solo: boolean; common: boolean;
  A: Squad; B: Squad; selection: Player[]; umpire?: Player;
  toss?: Side; decision?: "bat" | "bowl"; requestId?: string;
};
const sides: Side[] = ["A", "B"];
const formats: Record<Format, number> = { T10: 10, T20: 20, ODI: 50, Custom: 0 };
const steps = ["Format", "Teams", "Squads", "Toss & review"];
const squad = (name: string): Squad => ({ name, players: [], captain: "", keeper: "" });
const newDraft = (): Draft => ({ step: 0, format: "T10", custom: "5", solo: false, common: false, A: squad(""), B: squad(""), selection: [] });
const teamName = (draft: Draft, side: Side) => draft[side].name.trim() || "Team " + side;
const other = (side: Side): Side => side === "A" ? "B" : "A";
function readDraft(key: string): Draft {
  try {
    const json = sessionStorage.getItem(key);
    if (json) {
      const value = JSON.parse(json) as Draft;
      if (value.step >= 0 && value.step < 4 && value.format in formats && Array.isArray(value.A?.players) && Array.isArray(value.B?.players) && Array.isArray(value.selection)) return value;
    }
  } catch { /* The current setup remains usable without storage. */ }
  return newDraft();
}

export default function NewMatchPage() {
  const user = useAuthStore((state) => state.user);
  return <MatchSetup key={user?.id} ownerId={user?.id ?? ""} host={user?.name ?? "Signed-in account"}/>;
}

function MatchSetup({ ownerId, host }: { ownerId: string; host: string }) {
  const storageKey = "instantwicket:match-setup:v2:" + ownerId;
  const [draft, setDraft] = useState(() => readDraft(storageKey));
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"squads" | "umpire">("squads");
  const [guest, setGuest] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [notice, setNotice] = useState("");
  const debounced = useDebounce(query.trim(), 300);
  const heading = useRef<HTMLHeadingElement>(null);
  const locked = useRef(false);
  const completed = useRef(false);
  const navigate = useNavigate();
  const create = useCreateMatch();
  const addGuest = useAddGuest();
  const searchVisible = draft.step === 2 || (draft.step === 1 && mode === "umpire");
  const { data, isFetching, isError, refetch, hasNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ["setup-player-search", ownerId, debounced],
    initialPageParam: 1,
    enabled: !!ownerId && searchVisible && debounced.length >= 2 && !draft.requestId,
    queryFn: async ({ pageParam, signal }) => (await api.get<{players: PlayerSearchResult[]; has_more: boolean}>("/player_stats/search", {
      params: { q: debounced, page: pageParam, limit: 15 }, signal,
    })).data,
    getNextPageParam: (page, pages) => page.has_more ? pages.length + 1 : undefined,
    staleTime: 20_000,
  });
  useEffect(() => {
    if (completed.current) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify(draft)); } catch { /* Storage is optional. */ }
  }, [draft, storageKey]);

  const overs = draft.format === "Custom" ? Number(draft.custom) : formats[draft.format];
  const min = draft.solo ? 1 : 2;
  const members = (side: Side) => new Set(draft[side].players.map(p => p.id));
  const shared = new Set(draft.A.players.filter(p => members("B").has(p.id)).map(p => p.id));
  const validFormat = Number.isInteger(overs) && overs >= 1 && overs <= 50;
  const validNames = sides.every(side => draft[side].name.trim().length > 0) && draft.A.name.trim().toLowerCase() !== draft.B.name.trim().toLowerCase();
  const legalSquads = sides.every(side => {
    const ids = members(side);
    return ids.size >= min && ids.size <= 20 && draft[other(side)].players.some(p => ids.size - Number(ids.has(p.id)) >= min);
  }) && (draft.common || shared.size === 0);
  const nextOk = [validFormat, validNames, legalSquads][draft.step];

  function update(change: Partial<Draft>) { setDraft(previous => ({ ...previous, ...change })); }
  function setSquad(side: Side, change: Partial<Squad>) { setDraft(previous => ({ ...previous, [side]: { ...previous[side], ...change } })); }
  function moveStep(step: number) {
    update({ step });
    setMode("squads");
    setQuery("");
    setNotice("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  function toggle(p: Player) {
    update({ selection: draft.selection.some(v => v.id === p.id) ? draft.selection.filter(v => v.id !== p.id) : [...draft.selection, p] });
  }
  function assign(players: Player[], target: Side | "both") {
    const assigned = new Set(players.map(p => p.id));
    const next = Object.fromEntries(sides.map(side => {
      const add = target === side || target === "both";
      const roster = draft[side].players.filter(p => !assigned.has(p.id) || add);
      if (add) for (const p of players) if (!roster.some(v => v.id === p.id)) roster.push(p);
      const captain = roster.some(p => p.id === draft[side].captain) && (target !== "both" || !assigned.has(draft[side].captain)) ? draft[side].captain : "";
      const keeper = roster.some(p => p.id === draft[side].keeper) ? draft[side].keeper : "";
      return [side, { ...draft[side], players: roster, captain, keeper }];
    })) as Record<Side, Squad>;
    if (sides.some(side => next[side].players.length > 20)) { setNotice("A squad can contain at most 20 players."); return; }
    update({ ...next, selection: draft.selection.filter(p => !assigned.has(p.id)) });
    setNotice(players.length + (players.length === 1 ? " player assigned." : " players assigned."));
  }
  function remove(side: Side, id: string) {
    setSquad(side, { players: draft[side].players.filter(p => p.id !== id), captain: draft[side].captain === id ? "" : draft[side].captain, keeper: draft[side].keeper === id ? "" : draft[side].keeper });
    setNotice("Player removed. Use search to add a replacement.");
  }
  async function saveGuest() {
    if (!guestName.trim() || !/^\d{10}$/.test(guestPhone) || addGuest.isPending) return;
    try {
      const result = await addGuest.mutateAsync({ name: guestName.trim(), phone_no: guestPhone });
      setDraft(previous => previous.selection.some(p => p.id === result.player_id) ? previous : {
        ...previous, selection: [...previous.selection, { id: result.player_id, name: result.name }],
      });
      setGuest(false); setGuestName(""); setGuestPhone(""); setNotice("Guest added to the selection tray.");
    } catch (error) { notify.apiError(error, "Could not add this guest."); }
  }
  async function publish() {
    if (!validFormat || !validNames || !legalSquads || !draft.toss || !draft.decision || locked.current) return;
    locked.current = true;
    const requestId = draft.requestId ?? crypto.randomUUID();
    const pending = { ...draft, requestId };
    try { sessionStorage.setItem(storageKey, JSON.stringify(pending)); } catch { /* Keep the request ID in component state. */ }
    setDraft(pending);
    const encode = (side: Side) => draft[side].players.map(p => ({
      id: p.id, name: p.name, is_common_player: shared.has(p.id),
      is_captain: draft[side].captain === p.id, is_wicket_keeper: draft[side].keeper === p.id,
    }));
    try {
      const response = await create.mutateAsync({
        request_id: requestId, team_a_name: teamName(draft, "A"), team_b_name: teamName(draft, "B"),
        team_a_players: encode("A"), team_b_players: encode("B"), toss_winner_team_id: draft.toss, toss_decision: draft.decision,
        allow_common_player: draft.common, allow_solo_batting: draft.solo, overs_limit: overs, umpire_id: draft.umpire?.userId ?? "",
      });
      if (!response.match?.id) { setNotice("Match confirmation was incomplete. Retry this same request to recover it."); return; }
      completed.current = true;
      try { sessionStorage.removeItem(storageKey); } catch { /* Navigation still succeeds. */ }
      navigate("/matches/" + response.match.id + "/score");
    } catch (error) {
      if (isAxiosError(error) && error.response && error.response.status < 500 && error.response.status !== 408 && error.response.status !== 409) {
        update({ requestId: undefined });
        notify.apiError(error, "Review the setup before trying again.");
      } else {
        setNotice("Could not confirm creation. Retry this same request or check Your matches before starting a different setup.");
      }
    } finally { locked.current = false; }
  }

  const search = <div className="fixture-browser">
    <label className="fixture-field"><span><Search size={16} aria-hidden="true"/> Search {mode === "umpire" ? "registered umpires" : "players"}</span>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Name or exact phone number" type="search" autoComplete="off"/></label>
    {query.trim().length >= 2 && debounced === query.trim() && <>
      {isFetching && !data ? <ProductState title="Searching players" busy/> : isError ? <ProductState title="Player search unavailable" retry={() => void refetch()}/> :
        <div className="fixture-results" aria-label="Search results">
          {(data?.pages.flatMap(p => p.players) ?? []).filter(p => mode !== "umpire" || p.user_id).map(p => {
            const player = { id: p.player_id, name: p.name, userId: p.user_id };
            return mode === "umpire" ?
              <button type="button" className="product-button" key={p.player_id} onClick={() => { update({ umpire: player }); setMode("squads"); setQuery(""); }}>{p.name}</button> :
              <label key={p.player_id}><input type="checkbox" checked={draft.selection.some(v => v.id === p.player_id)} onChange={() => toggle(player)}/><span>{p.name}</span>{p.phone_no && <small>{p.phone_no}</small>}</label>;
          })}
          {data && !data.pages.some(page => page.players.some(p => mode !== "umpire" || p.user_id)) && <p>No matching {mode === "umpire" ? "registered players on these pages" : "players"}.</p>}
          {hasNextPage && <button type="button" className="product-button" disabled={isFetching} onClick={() => void fetchNextPage()}>Load more players</button>}
        </div>}
    </>}
  </div>;

  return <main className="product-page wizard-page fixture-setup">
    <ProductHeading section="Matchday" title="Set up a match" description="Choose the format, name the sides and put your teams on the field." action={draft.step > 0 && !draft.requestId ?
      <button className="product-button" type="button" onClick={() => moveStep(draft.step - 1)}><ChevronLeft size={18}/> Back</button> :
      <Link className="product-button" to="/matches"><ChevronLeft size={18}/> Matches</Link>}/>
    <ol className="wizard-progress" aria-label="Match setup progress">{steps.map((label, i) => <li key={label} aria-current={draft.step === i ? "step" : undefined} data-done={draft.step > i}><span>{i + 1}</span><strong>{label}</strong></li>)}</ol>
    <div className="wizard-layout">
      <section className="product-section wizard-step fixture-step" aria-labelledby="fixture-step-heading">
        <h2 id="fixture-step-heading" ref={heading} tabIndex={-1}>{["Choose a format", "Name your teams", "Build the squads", "Toss and match review"][draft.step]}</h2>
        {draft.step === 0 && <>
          <div className="fixture-formats">{(Object.keys(formats) as Format[]).map(format => <button key={format} type="button" className="product-button" aria-pressed={draft.format === format} onClick={() => update({ format })}><strong>{format}</strong><small>{format === "Custom" ? "1–50 overs" : formats[format] + " overs"}</small></button>)}</div>
          {draft.format === "Custom" && <label className="fixture-field">Overs per innings<input type="number" min={1} max={50} value={draft.custom} onChange={e => update({ custom: e.target.value })}/></label>}
        </>}
        {draft.step === 1 && <>
          <div className="fixture-sides">{sides.map(side => <label className="fixture-field" key={side}>Team {side} name<input maxLength={60} value={draft[side].name} onChange={e => setSquad(side, { name: e.target.value })}/></label>)}</div>
          <p className="fixture-note">Host <strong>{host}</strong></p>
          <div className="product-actions"><button className="product-button" type="button" aria-expanded={mode === "umpire"} onClick={() => { setMode(mode === "umpire" ? "squads" : "umpire"); setQuery(""); }}>{draft.umpire ? "Change umpire" : "Choose an umpire (optional)"}</button>
          {draft.umpire && <button className="product-button" type="button" onClick={() => update({ umpire: undefined })}>Remove {draft.umpire.name}</button>}</div>
          {mode === "umpire" && search}
          <label className="fixture-check"><input type="checkbox" checked={draft.solo} onChange={e => update({ solo: e.target.checked })}/><span><strong>Allow solo batting</strong><small>The last remaining eligible batter may continue without a partner.</small></span></label>
          <label className="fixture-check"><input type="checkbox" checked={draft.common} onChange={e => update({ common: e.target.checked })}/><span><strong>Allow common players</strong><small>A player may be explicitly assigned to both squads.</small></span></label>
        </>}
        {draft.step === 2 && <>
          <p className="fixture-note">Choose {min}–20 players per side. Select players across several searches, then assign the group.</p>
          {search}
          <button className="product-button" type="button" aria-expanded={guest} onClick={() => setGuest(!guest)}>Add a guest player</button>
          {guest && <div className="fixture-guest">
            <label className="fixture-field">Guest name<input value={guestName} maxLength={60} onChange={e => setGuestName(e.target.value)}/></label>
            <label className="fixture-field">Guest phone<input type="tel" inputMode="numeric" autoComplete="off" maxLength={10} value={guestPhone} onChange={e => setGuestPhone(e.target.value.replace(/\D/g, ""))}/></label>
            <button type="button" className="product-button" disabled={!guestName.trim() || guestPhone.length !== 10 || addGuest.isPending} onClick={() => void saveGuest()}>Add to selection</button>
          </div>}
          {!!draft.selection.length && <section className="fixture-tray" aria-label="Selected players">
            <strong><Users size={17} aria-hidden="true"/> {draft.selection.length} selected</strong>
            <div className="fixture-chips">{draft.selection.map(p => <button className="product-button" type="button" key={p.id} onClick={() => toggle(p)} aria-label={"Deselect " + p.name}>{p.name} ×</button>)}</div>
            <div className="product-actions">{sides.map(side => <button type="button" className="product-button" key={side} onClick={() => assign(draft.selection, side)}>Assign to {teamName(draft, side)}</button>)}{draft.common && <button type="button" className="product-button" onClick={() => assign(draft.selection, "both")}>Assign to both</button>}</div>
          </section>}
          <div className="fixture-sides">{sides.map(side => <section className="fixture-squad" key={side} aria-label={teamName(draft, side)}>
            <h3>{teamName(draft, side)} <small>{draft[side].players.length}/20</small></h3>
            {draft[side].players.length ? <ul>{draft[side].players.map(p => <li key={p.id}><span>{p.name}{shared.has(p.id) && <small>Common player</small>}</span>
              <button type="button" onClick={() => assign([p], other(side))} aria-label={"Move " + p.name + " to " + teamName(draft, other(side))}>Move</button>
              <button type="button" onClick={() => remove(side, p.id)} aria-label={"Remove " + p.name + " from " + teamName(draft, side)}>Remove</button></li>)}</ul> : <p>No players assigned.</p>}
            <label className="fixture-field">Captain<select value={draft[side].captain} onChange={e => setSquad(side, { captain: e.target.value })}><option value="">No captain</option>{draft[side].players.filter(p => !shared.has(p.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="fixture-field">Wicketkeeper<select value={draft[side].keeper} onChange={e => setSquad(side, { keeper: e.target.value })}><option value="">No wicketkeeper</option>{draft[side].players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          </section>)}</div>
          {!legalSquads && <p className="fixture-note">Each side needs enough distinct batters and at least one opposing bowler.</p>}
        </>}
        {draft.step === 3 && <fieldset disabled={!!draft.requestId} className="fixture-review">
          <legend>Toss winner</legend>
          <div className="product-actions">{sides.map(side => <button type="button" key={side} className="product-button" aria-pressed={draft.toss === side} onClick={() => update({ toss: side })}>{teamName(draft, side)}</button>)}<button type="button" className="product-button" onClick={() => update({ toss: crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? "A" : "B" })}>Toss a coin</button></div>
          <p>Toss decision</p>
          <div className="product-actions">{(["bat", "bowl"] as const).map(decision => <button type="button" className="product-button" key={decision} aria-pressed={draft.decision === decision} onClick={() => update({ decision })}>{decision === "bat" ? "Bat first" : "Bowl first"}</button>)}</div>
          <div className="fixture-sides">{sides.map(side => <section className="fixture-squad" key={side}><h3>{teamName(draft, side)}</h3><ul>{draft[side].players.map(p => <li key={p.id}>{p.name}{p.id === draft[side].captain ? " · Captain" : ""}{p.id === draft[side].keeper ? " · Wicketkeeper" : ""}{shared.has(p.id) ? " · Common player" : ""}</li>)}</ul></section>)}</div>
        </fieldset>}
        {notice && <p className="fixture-note" role="status">{notice}</p>}
      </section>
      <aside className="product-board wizard-summary">
        <small className="product-kicker">Fixture preview</small>
        <h2>{teamName(draft, "A")} <small>vs</small> {teamName(draft, "B")}</h2>
        <dl><div><dt>Format</dt><dd>{draft.format} · {validFormat ? overs : "—"} overs</dd></div><div><dt>Squads</dt><dd>{draft.A.players.length} vs {draft.B.players.length}</dd></div><div><dt>Host</dt><dd>{host}</dd></div><div><dt>Umpire</dt><dd>{draft.umpire?.name ?? "None assigned"}</dd></div><div><dt>Rules</dt><dd>{draft.solo ? "Solo batting" : "Standard batting"}{draft.common ? " · Common players allowed" : ""}</dd></div>{draft.toss && <div><dt>Toss</dt><dd>{teamName(draft, draft.toss)}{draft.decision && " elects to " + draft.decision}</dd></div>}</dl>
      </aside>
    </div>
    <footer className="wizard-footer"><span>Step {draft.step + 1} of {steps.length}</span>{draft.step < 3 ?
      <button type="button" className="product-button product-button--primary" disabled={!nextOk} onClick={() => moveStep(draft.step + 1)}>Continue <ChevronRight size={17}/></button> :
      <button type="button" className="product-button product-button--primary" disabled={!validFormat || !validNames || !legalSquads || !draft.toss || !draft.decision || create.isPending} onClick={() => void publish()}><Play size={16}/>{create.isPending ? "Creating match…" : draft.requestId ? "Retry same request" : "Create and score"}</button>}</footer>
  </main>;
}
