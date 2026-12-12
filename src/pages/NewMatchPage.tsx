import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Trophy,
  Users,
  Play,
  Search,
} from "lucide-react";

import { ProductHeading } from "@/components/common/ProductUI";
import { useSearchPlayerStats, useAddGuest } from "../hooks/usePlayerQueries";
import { notify } from "@/lib/notifications";
import type { PlayerSearchResult } from "../types/api";

/** A player slotted into a squad, however they were sourced. */
interface SelectedPlayer {
  id: string;
  name: string;
  user_id?: string;
}

interface PlayerSearchInputProps {
  placeholder: string;
  value?: SelectedPlayer | null;
  onSelect: (player: SelectedPlayer) => void;
  excludeIds?: string[];
  umpireOnly?: boolean;
}
import { useDebounce } from "../hooks/useDebounce";
import { useCreateMatch } from "../hooks/useMatchMutations";

// ============================================================================
// REUSABLE PLAYER SEARCH WITH INLINE GUEST ADDING (PUSH-DOWN DESIGN)
// ============================================================================
const PlayerSearchInput = ({
  placeholder,
  value,
  onSelect,
  excludeIds = [],
  umpireOnly = false,
}: PlayerSearchInputProps) => {
  const [query, setQuery] = useState(value?.name || "");
  const debounced = useDebounce(query, 300);
  const { data, isPending } = useSearchPlayerStats(debounced);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // State for inline guest creation
  const [newPhone, setNewPhone] = useState("");
  const { mutateAsync: addGuest, isPending: isAddingGuest } = useAddGuest();

  // Close dropdown if clicked outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleAddGuest = async () => {
    if (newPhone.length < 10) return;
    try {
      const newPlayer = await addGuest({ name: query, phone_no: newPhone });
      onSelect({
        id: newPlayer.player_id || newPlayer.id,
        name: newPlayer.name,
        user_id: newPlayer.user_id,
      });
      setQuery(newPlayer.name);
      setOpen(false);
      setNewPhone("");
    } catch (err) {
      // alert() blocks the whole tab; the app already has toasts everywhere
      // else.
      notify.apiError(err, "Failed to add player");
    }
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="w-full bg-background border border-border text-foreground text-sm rounded-lg py-2 px-3 focus:border-primary outline-none"
        placeholder={placeholder}
      />
      {open && query && (
        <div className="w-full bg-card border border-border rounded-lg mt-1 shadow-sm flex flex-col overflow-hidden">
          {isPending ? (
            <div className="p-3 text-xs font-bold text-primary animate-pulse">
              Searching...
            </div>
          ) : (
            <>
              {/* SCROLLABLE RESULTS */}
              {data && data.length > 0 && (
                <div className="max-h-33.75 overflow-y-auto no-scrollbar">
                  {data.map((p: PlayerSearchResult) => (
                    <button type="button"
                      key={p.player_id}
                      disabled={excludeIds.includes(p.player_id) || (umpireOnly && !p.user_id)}
                      onClick={() => {
                        onSelect({
                          id: p.player_id,
                          name: p.name,
                          user_id: p.user_id,
                        });
                        setQuery(p.name);
                        setOpen(false);
                      }}
                      className={`p-2 w-full text-left text-sm border-b border-border/50 hover:bg-primary/10 cursor-pointer ${
                        excludeIds.includes(p.player_id)
                          ? "opacity-50 pointer-events-none"
                          : ""
                      }`}
                    >
                      <div className="font-bold text-foreground">{p.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {p.phone_no}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* 🔥 GUEST FORM ONLY SHOWS IF TYPED >= 3 CHARACTERS */}
              {!umpireOnly && query.length >= 3 && (
                <div className="p-3 bg-muted/20 border-t border-border/50 shrink-0">
                  <p className="text-xs font-bold text-muted-foreground mb-2">
                    {data && data.length > 0
                      ? "Not the right player? Add new:"
                      : "Player not found. Add new:"}
                  </p>
                  <input
                    type="tel"
                    maxLength={10}
                    value={newPhone}
                    onChange={(e) => {
                      let val = e.target.value.replace(/\D/g, "");
                      if (val.startsWith("0")) val = val.slice(1);
                      setNewPhone(val);
                    }}
                    placeholder="10-digit Phone No."
                    className="w-full bg-background border border-border text-foreground rounded py-2 px-3 text-xs focus:border-primary outline-none mb-2 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={handleAddGuest}
                    disabled={isAddingGuest || newPhone.length < 10}
                    className="w-full bg-primary text-background px-3 py-2 rounded font-bold text-xs hover:bg-primary/90 disabled:opacity-50 transition-colors"
                  >
                    {isAddingGuest ? "Adding..." : "+ Add Player"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
function readSetupValue(key: string, fallback: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem("iw-setup-preferences") ?? "{}");
    return typeof saved[key] === "string" ? saved[key] : fallback;
  } catch { return fallback; }
}

const NewMatchPage = () => {
  const navigate = useNavigate();
  const creationLock = useRef(false);
  const { mutateAsync: createMatch, isPending: isCreatingMatch } =
    useCreateMatch();

  const [step, setStep] = useState(1);
  const totalSteps = 4;

  const [matchType, setMatchType] = useState(() => readSetupValue("format", "T20"));
  const [customOvers, setCustomOvers] = useState(() => readSetupValue("overs", "5"));

  const [teamA, setTeamA] = useState("");
  const [teamB, setTeamB] = useState("");

  const [umpire1, setUmpire1] = useState<{
    id: string;
    name: string;
    user_id?: string;
  } | null>(null);

  const [commonPlayer, setCommonPlayer] = useState<{
    id: string;
    name: string;
    user_id?: string;
  } | null>(null);

  const [allowUmpire, setAllowUmpire] = useState(false);
  const [allowSolo, setAllowSolo] = useState(() => readSetupValue("solo", "false") === "true");
  const [allowCommon, setAllowCommon] = useState(false);

  const [matchTossWinner, setMatchTossWinner] = useState<string | null>(null);
  const [matchTossDecision, setMatchTossDecision] = useState<
    "bat" | "bowl" | null
  >(null);

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 300);
  const { data: searchResults, isPending: isSearching } =
    useSearchPlayerStats(debouncedSearch);

  const [teamAPlayers, setTeamAPlayers] = useState<
    { id: string; name: string; user_id?: string }[]
  >([]);
  const [teamBPlayers, setTeamBPlayers] = useState<
    { id: string; name: string; user_id?: string }[]
  >([]);

  // Main Search Bar Guest State
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerPhone, setNewPlayerPhone] = useState("");
  const { mutateAsync: addGuest, isPending: isAddingGuest } = useAddGuest();

  const handleNext = () => setStep((prev) => Math.min(prev + 1, totalSteps));
  const handleBack = () => setStep((prev) => Math.max(prev - 1, 1));

  const handleHeaderBack = () => {
    if (step > 1) {
      handleBack();
    } else {
      navigate("/matches");
    }
  };

  useEffect(() => {
    try {
      sessionStorage.setItem("iw-setup-preferences", JSON.stringify({ format: matchType, overs: customOvers, solo: String(allowSolo) }));
    } catch { /* storage is optional */ }
  }, [matchType, customOvers, allowSolo]);

  // filter(Boolean) does not narrow away undefined in TypeScript, hence the
  // explicit predicate.
  const allSelectedIds: string[] = [
    umpire1?.id,
    commonPlayer?.id,
    ...teamAPlayers.map((p) => p.id),
    ...teamBPlayers.map((p) => p.id),
  ].filter((id): id is string => Boolean(id));

  const maxRegularPlayers = allowCommon ? 10 : 11;
  const minRequiredPlayers = allowCommon ? 2 : 3; // 🔥 MIN PLAYERS LOGIC

  const addPlayerToTeam = (
    player: PlayerSearchResult | SelectedPlayer,
    team: "A" | "B",
  ) => {
    const formattedPlayer: SelectedPlayer = {
      id: "player_id" in player ? player.player_id : player.id,
      name: player.name,
      user_id: player.user_id,
    };
    if (allSelectedIds.includes(formattedPlayer.id)) { notify.warning("That player is already assigned."); return; }
    if (team === "A" && teamAPlayers.length < maxRegularPlayers) {
      setTeamAPlayers([...teamAPlayers, formattedPlayer]);
    } else if (team === "B" && teamBPlayers.length < maxRegularPlayers) {
      setTeamBPlayers([...teamBPlayers, formattedPlayer]);
    }
    setSearchQuery("");
  };

  const removePlayerFromTeam = (playerId: string, team: "A" | "B") => {
    if (team === "A") {
      setTeamAPlayers((prev) => prev.filter((p) => p.id !== playerId));
    } else {
      setTeamBPlayers((prev) => prev.filter((p) => p.id !== playerId));
    }
  };

  const handleStartMatch = async () => {
    if (creationLock.current || !matchTossWinner || !matchTossDecision) return;
    creationLock.current = true;
    try {
      let finalOvers = 5;
      if (matchType === "T20") finalOvers = 20;
      else if (matchType === "T10") finalOvers = 10;
      else if (matchType === "ODI") finalOvers = 50;
      else finalOvers = Number(customOvers);

      const formattedTeamA = teamAPlayers.map((p, index) => ({
        id: p.id,
        name: p.name,
        phone_no: "",
        is_common_player: false,
        is_captain: index === 0,
        is_wicket_keeper: false,
      }));

      if (commonPlayer) {
        formattedTeamA.push({
          id: commonPlayer.id,
          name: commonPlayer.name,
          phone_no: "",
          is_common_player: true,
          is_captain: false,
          is_wicket_keeper: false,
        });
      }

      const formattedTeamB = teamBPlayers.map((p, index) => ({
        id: p.id,
        name: p.name,
        phone_no: "",
        is_common_player: false,
        is_captain: index === 0,
        is_wicket_keeper: false,
      }));

      if (commonPlayer) {
        formattedTeamB.push({
          id: commonPlayer.id,
          name: commonPlayer.name,
          phone_no: "",
          is_common_player: true,
          is_captain: false,
          is_wicket_keeper: false,
        });
      }

      const payload = {
        team_a_name: teamA.trim(),
        team_b_name: teamB.trim(),
        team_a_players: formattedTeamA,
        team_b_players: formattedTeamB,
        toss_winner_team_id: matchTossWinner === teamA ? "A" : "B",
        toss_decision: matchTossDecision!,
        allow_common_player: !!commonPlayer,
        allow_solo_batting: allowSolo,
        overs_limit: finalOvers,
        umpire_id: umpire1?.user_id || "",
      };

      const response = await createMatch(payload);

      const finalMatchId = response.match?.id || response.match_id;
      if (!finalMatchId) { notify.error("Match creation could not be confirmed. Check the matches directory before retrying."); return; }
      navigate(`/matches/${finalMatchId}/score`);
    } catch (error) {
      notify.apiError(error, "Could not confirm match creation. Check the matches directory before retrying.");
    } finally { creationLock.current = false; }
  };

  // ---------------------------------------------------------------------------
  // STEP 1: MATCH FORMAT & OVERS
  // ---------------------------------------------------------------------------
  const renderStep1 = () => (
    <div className="animate-fade-in space-y-6">
      <h2 className="text-xl font-bold text-foreground flex items-center gap-2 mb-4">
        <Trophy className="w-5 h-5 text-primary" /> Select Match Format
      </h2>
      <div className="grid grid-cols-2 gap-4">
        {["T20", "ODI", "T10", "Custom"].map((type) => (
          <button
            key={type}
            onClick={() => setMatchType(type)}
            className={`p-4 rounded-xl border-2 font-bold transition-all ${
              matchType === type
                ? "bg-primary/20 border-primary text-primary"
                : "bg-card border-border text-muted-foreground hover:border-primary/50"
            }`}
          >
            {type}
          </button>
        ))}
      </div>
      {matchType === "Custom" && (
        <div className="mt-4 animate-fade-in">
          <label className="text-xs font-bold text-muted-foreground uppercase mb-2 block">
            Number of Overs
          </label>
          <input
            type="number"
            min="1"
            max="50"
            value={customOvers}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, "");
              if (val === "") {
                setCustomOvers("");
                return;
              }
              const num = parseInt(val, 10);
              if (num > 50) {
                setCustomOvers("50");
              } else if (num > 0) {
                setCustomOvers(num.toString());
              }
            }}
            onBlur={() => {
              if (!customOvers || parseInt(customOvers, 10) < 1) {
                setCustomOvers("5");
              }
            }}
            placeholder="e.g. 15"
            className="w-full bg-card border border-border text-foreground rounded-xl py-3 px-4 focus:outline-none focus:border-primary transition-colors"
          />
        </div>
      )}
    </div>
  );

  // ---------------------------------------------------------------------------
  // STEP 2: TEAMS, UMPIRE, & SOLO BATTING
  // ---------------------------------------------------------------------------
  const renderStep2 = () => (
    <div className="animate-fade-in space-y-6">
      <h2 className="text-xl font-bold text-foreground flex items-center gap-2 mb-4">
        <Users className="w-5 h-5 text-primary" /> Name Your Teams
      </h2>
      <div className="space-y-4">
        <div>
          <label className="text-xs font-bold text-muted-foreground uppercase mb-2 block">
            Team A Name
          </label>
          <input
            type="text"
            value={teamA}
            onChange={(e) => setTeamA(e.target.value)}
            placeholder="e.g. Warriors"
            className="w-full bg-card border border-border text-foreground rounded-xl py-3 px-4 focus:outline-none focus:border-primary"
          />
          {teamA.trim().length > 0 && teamA.trim().length < 3 && (
            <p className="text-destructive text-xs font-bold mt-1">
              Must be at least 3 characters.
            </p>
          )}
        </div>
        <div className="flex justify-center py-2 text-muted-foreground font-black italic">
          VS
        </div>
        <div>
          <label className="text-xs font-bold text-muted-foreground uppercase mb-2 block">
            Team B Name
          </label>
          <input
            type="text"
            value={teamB}
            onChange={(e) => setTeamB(e.target.value)}
            placeholder="e.g. Titans"
            className="w-full bg-card border border-border text-foreground rounded-xl py-3 px-4 focus:outline-none focus:border-primary"
          />
          {teamB.trim().length > 0 && teamB.trim().length < 3 && (
            <p className="text-destructive text-xs font-bold mt-1">
              Must be at least 3 characters.
            </p>
          )}
          {teamA.trim() &&
            teamB.trim() &&
            teamA.trim().toLowerCase() === teamB.trim().toLowerCase() && (
              <p className="text-destructive text-xs font-bold mt-2">
                Teams cannot have the exact same name.
              </p>
            )}
        </div>
      </div>

      <div className="pt-6 mt-6 border-t border-border space-y-4">
        <div className="flex items-center justify-between bg-card border border-border rounded-xl p-4 shadow-sm">
          <div>
            <p className="text-sm font-bold text-foreground">
              Match Official (Umpire)
            </p>
            <p className="text-xs text-muted-foreground">
              Assign an umpire to score the match
            </p>
          </div>
          <button
            onClick={() => {
              setAllowUmpire(!allowUmpire);
              if (allowUmpire) setUmpire1(null);
            }}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              allowUmpire ? "bg-primary" : "bg-border"
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                allowUmpire ? "translate-x-6" : ""
              }`}
            />
          </button>
        </div>

        {allowUmpire && (
          <div className="animate-fade-in pl-1">
            <label className="text-xs font-bold text-muted-foreground block mb-2">
              Select Umpire
            </label>
            <PlayerSearchInput
              placeholder="Search Umpire Name or Phone..."
              umpireOnly
              value={umpire1}
              onSelect={setUmpire1}
              excludeIds={allSelectedIds}
            />
          </div>
        )}

        <div className="flex items-center justify-between bg-card border border-border rounded-xl p-4 shadow-sm">
          <div>
            <p className="text-sm font-bold text-foreground">
              Solo Player Mode
            </p>
            <p className="text-xs text-muted-foreground">
              Batsman can play without a non-striker
            </p>
          </div>
          <button
            onClick={() => setAllowSolo(!allowSolo)}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              allowSolo ? "bg-primary" : "bg-border"
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                allowSolo ? "translate-x-6" : ""
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );

  // ---------------------------------------------------------------------------
  // STEP 3: THE GROUND (PLAYER SELECTION + CAPTAINCY + COMMON PLAYER)
  // ---------------------------------------------------------------------------
  const renderStep3 = () => (
    <div className="animate-fade-in space-y-4">
      <h2 className="text-xl font-bold text-foreground text-center mb-6">
        The Ground
        <span className="block text-sm text-muted-foreground font-normal mt-1">
          Add at least {minRequiredPlayers} players per team. First pick is
          Captain!
        </span>
      </h2>

      {/* MAIN SEARCH BAR */}
      <div className="relative w-full mb-2">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search Player by Name or Phone..."
          className="w-full bg-card border border-border text-foreground rounded-lg py-2 pl-9 pr-4 focus:outline-none focus:border-primary text-sm transition-colors"
        />
      </div>

      {/* 🔥 PUSH-DOWN SEARCH RESULTS & GUEST ADD */}
      {searchQuery && (
        <div className="w-full bg-card border border-border rounded-lg mb-6 flex flex-col overflow-hidden shadow-sm animate-fade-in">
          {isSearching ? (
            <div className="p-3 text-center text-xs text-primary font-semibold animate-pulse">
              Searching database...
            </div>
          ) : (
            <>
              {/* SCROLLABLE RESULTS */}
              {searchResults && searchResults.length > 0 && (
                <div className="max-h-55 overflow-y-auto no-scrollbar">
                  {searchResults.map((player: PlayerSearchResult) => {
                    const isBlocked = allSelectedIds.includes(player.player_id);

                    return (
                      <div
                        key={player.player_id}
                        className={`p-3 border-b ${
                          isBlocked
                            ? "border-border/30 opacity-50 bg-background"
                            : "border-border/50 bg-card hover:bg-primary/5"
                        } flex items-center justify-between transition-colors`}
                      >
                        <div>
                          <span className="text-foreground text-sm font-bold block truncate max-w-30">
                            {player.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {player.phone_no}
                          </span>
                          {isBlocked && (
                            <span className="text-[9px] text-destructive font-bold ml-1 uppercase">
                              Already assigned
                            </span>
                          )}
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            onClick={() => addPlayerToTeam(player, "A")}
                            disabled={
                              teamAPlayers.length >= maxRegularPlayers ||
                              isBlocked
                            }
                            className="text-xs bg-background border border-border px-3 py-1.5 rounded hover:border-primary text-foreground disabled:opacity-30 transition-colors"
                          >
                            Add to A
                          </button>
                          <button
                            onClick={() => addPlayerToTeam(player, "B")}
                            disabled={
                              teamBPlayers.length >= maxRegularPlayers ||
                              isBlocked
                            }
                            className="text-xs bg-background border border-border px-3 py-1.5 rounded hover:border-destructive text-foreground disabled:opacity-30 transition-colors"
                          >
                            Add to B
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 🔥 LOCKED GUEST FORM AT BOTTOM (ONLY >= 3 CHARACTERS) */}
              {searchQuery.length >= 3 && (
                <div className="p-3 bg-muted/20 border-t border-border/50 shrink-0">
                  <p className="text-xs font-bold text-muted-foreground mb-2">
                    {searchResults && searchResults.length > 0
                      ? "Not the right player? No problem add as guest."
                      : "Player not found. Add as guest?"}
                  </p>
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      placeholder="Player Full Name"
                      value={newPlayerName}
                      onChange={(e) => setNewPlayerName(e.target.value)}
                      className="w-full bg-background border border-border text-foreground rounded-md py-1.5 px-3 text-sm focus:border-primary outline-none"
                    />
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        placeholder="10-digit Phone No."
                        maxLength={10}
                        value={newPlayerPhone}
                        onChange={(e) => {
                          let val = e.target.value.replace(/\D/g, "");
                          if (val.startsWith("0")) val = val.slice(1);
                          setNewPlayerPhone(val);
                        }}
                        className="w-full bg-background border border-border text-foreground rounded-md py-1.5 px-3 text-sm focus:border-primary outline-none"
                      />
                      <button
                        disabled={
                          isAddingGuest ||
                          newPlayerName.length < 3 ||
                          newPlayerPhone.length < 10
                        }
                        onClick={async () => {
                          try {
                            await addGuest({
                              name: newPlayerName,
                              phone_no: newPlayerPhone,
                            });
                            setSearchQuery(newPlayerPhone);
                            setNewPlayerName("");
                            setNewPlayerPhone("");
                          } catch (err) {
                            notify.apiError(err, "Failed to add guest player.");
                          }
                        }}
                        className="bg-primary text-background px-4 rounded-md font-bold text-sm disabled:opacity-50 whitespace-nowrap"
                      >
                        {isAddingGuest ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* PLAYING 11 GRID */}
      <div className="relative w-full bg-border/30 border-2 border-border rounded-3xl p-4 overflow-hidden mt-6 shadow-inner z-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1/4 h-[90%] border-2 border-border/50 rounded-[100px] pointer-events-none z-0" />

        <div className="flex gap-4 relative z-10">
          {/* TEAM A COLUMN */}
          <div className="flex-1 space-y-2 min-w-0">
            <h3 className="text-center font-bold text-primary text-sm mb-4 border-b border-border pb-2 truncate">
              {teamA || "Team A"}
            </h3>

            {Array.from({ length: maxRegularPlayers }).map((_, i) => {
              const player = teamAPlayers[i];
              const isCaptain = i === 0;

              return (
                <div
                  key={`a-${i}`}
                  // 🔥 FLASH/HIGHLIGHT STYLING FOR ADDED PLAYERS
                  className={`flex items-center gap-2 p-2 border rounded-lg relative group transition-all duration-300 ${
                    player
                      ? "bg-primary/5 border-primary"
                      : "bg-background/50 border-border/50"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      player
                        ? "bg-primary/20 text-primary"
                        : "bg-border text-muted-foreground"
                    }`}
                  >
                    {i + 1}
                  </div>
                  <span
                    className={`text-xs truncate flex-1 ${
                      player
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground italic"
                    }`}
                  >
                    {player
                      ? player.name
                      : isCaptain
                        ? "Empty (Captain)"
                        : "Empty Slot"}
                  </span>
                  {isCaptain && player && (
                    <span className="absolute -top-2 -right-1 bg-warning text-background text-[9px] font-black px-1.5 py-0.5 rounded shadow z-20">
                      CAP
                    </span>
                  )}
                  {player && (
                    <button
                      onClick={() => removePlayerFromTeam(player.id, "A")}
                      className="text-muted-foreground hover:text-destructive transition-colors px-1"
                    >
                      &times;
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* TEAM B COLUMN */}
          <div className="flex-1 space-y-2 min-w-0">
            <h3 className="text-center font-bold text-destructive text-sm mb-4 border-b border-border pb-2 truncate">
              {teamB || "Team B"}
            </h3>

            {Array.from({ length: maxRegularPlayers }).map((_, i) => {
              const player = teamBPlayers[i];
              const isCaptain = i === 0;

              return (
                <div
                  key={`b-${i}`}
                  // 🔥 FLASH/HIGHLIGHT STYLING FOR ADDED PLAYERS
                  className={`flex items-center gap-2 p-2 border rounded-lg relative flex-row-reverse group transition-all duration-300 ${
                    player
                      ? "bg-destructive/5 border-destructive shadow-[0_0_8px_rgba(255,107,107,0.3)]"
                      : "bg-background/50 border-border/50"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      player
                        ? "bg-destructive/20 text-destructive"
                        : "bg-border text-muted-foreground"
                    }`}
                  >
                    {i + 1}
                  </div>
                  <span
                    className={`text-xs truncate flex-1 text-right ${
                      player
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground italic"
                    }`}
                  >
                    {player
                      ? player.name
                      : isCaptain
                        ? "Empty (Captain)"
                        : "Empty Slot"}
                  </span>
                  {isCaptain && player && (
                    <span className="absolute -top-2 -left-1 bg-warning text-background text-[9px] font-black px-1.5 py-0.5 rounded shadow z-20">
                      CAP
                    </span>
                  )}
                  {player && (
                    <button
                      onClick={() => removePlayerFromTeam(player.id, "B")}
                      className="text-muted-foreground hover:text-destructive transition-colors px-1"
                    >
                      &times;
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 🔥 COMMON PLAYER TOGGLE */}
      <div className="mt-8 pt-6 border-t border-border space-y-4">
        <div className="flex items-center justify-between bg-card border border-border rounded-xl p-4 shadow-sm">
          <div>
            <p className="text-sm font-bold text-foreground">
              Allow Common Player
            </p>
            <p className="text-xs text-muted-foreground">
              A designated player fields/bats for both teams
            </p>
          </div>
          <button
            onClick={() => {
              setAllowCommon(!allowCommon);
              if (allowCommon) setCommonPlayer(null); // Clear if toggled off
            }}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              allowCommon ? "bg-primary" : "bg-border"
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                allowCommon ? "translate-x-6" : ""
              }`}
            />
          </button>
        </div>

        {/* COMMON PLAYER SEARCH */}
        {allowCommon && (
          <div className="animate-fade-in pl-1">
            <label className="text-xs font-bold text-muted-foreground block mb-2">
              Select Common Player
            </label>
            {!commonPlayer ? (
              <PlayerSearchInput
                placeholder="Search Player to add to both teams..."
                value={commonPlayer}
                onSelect={setCommonPlayer}
                excludeIds={allSelectedIds}
              />
            ) : (
              <div className="flex items-center justify-between p-3 bg-card border border-warning shadow-[0_0_10px_rgba(234,179,8,0.2)] rounded-xl mx-auto max-w-xs mt-2 transition-all">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-warning/20 text-warning flex items-center justify-center font-black text-sm">
                    C
                  </div>
                  <div>
                    <p className="text-sm font-bold text-foreground">
                      {commonPlayer.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Plays for both teams
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setCommonPlayer(null)}
                  className="text-muted-foreground hover:text-destructive p-2 transition-colors"
                >
                  &times;
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // ---------------------------------------------------------------------------
  // STEP 4: MATCH TOSS
  // ---------------------------------------------------------------------------
  const steps = ["Format", "Teams", "Squads", "Toss & review"];
  const validOvers = /^\d+$/.test(customOvers) && Number(customOvers) >= 1 && Number(customOvers) <= 50;
  const canAdvance = step === 1 ? matchType !== "Custom" || validOvers : step === 2 ?
    teamA.trim().length >= 3 && teamB.trim().length >= 3 && teamA.trim().length <= 60 && teamB.trim().length <= 60 &&
    teamA.trim().toLowerCase() !== teamB.trim().toLowerCase() && (!allowUmpire || !!umpire1?.user_id) :
    (!allowCommon || !!commonPlayer) && teamAPlayers.length >= minRequiredPlayers && teamBPlayers.length >= minRequiredPlayers &&
    teamAPlayers.length <= maxRegularPlayers && teamBPlayers.length <= maxRegularPlayers;
  const oversLabel = matchType === "T20" ? "20" : matchType === "T10" ? "10" : matchType === "ODI" ? "50" : customOvers;
  return <main className="product-page wizard-page">
    <ProductHeading section="Scoring" title="New match" description="Set the conditions before the first delivery." action={<button className="product-button" onClick={handleHeaderBack} aria-label={step === 1 ? "Leave match setup" : "Go to previous step"}><ChevronLeft size={18}/> Back</button>}/>
    <ol className="wizard-progress" aria-label="Match setup progress">{steps.map((name, index) => <li key={name} aria-current={index + 1 === step ? "step" : undefined} data-done={index + 1 < step}><span>{index + 1}</span><strong>{name}</strong></li>)}</ol>
    <div className="wizard-layout">
      <section className="product-section wizard-step" aria-label={steps[step - 1]}>
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
        {step === 4 && <div className="wizard-toss">
          <h2>Record the toss</h2><p>Select the toss winner and their decision, or toss in the app.</p>
          <div className="product-actions">{[teamA, teamB].map((name) => <button key={name} className={matchTossWinner === name ? "product-button product-button--primary" : "product-button"} aria-pressed={matchTossWinner === name} onClick={() => { setMatchTossWinner(name); setMatchTossDecision(null); }}>{name}</button>)}
            <button className="product-button" onClick={() => { const coin = crypto.getRandomValues(new Uint8Array(1))[0]; setMatchTossWinner(coin % 2 ? teamA : teamB); setMatchTossDecision(null); }}>Toss a coin</button></div>
          {matchTossWinner && <div className="product-actions" aria-label="Toss decision">{(["bat", "bowl"] as const).map((decision) => <button key={decision} className={matchTossDecision === decision ? "product-button product-button--primary" : "product-button"} aria-pressed={matchTossDecision === decision} onClick={() => setMatchTossDecision(decision)}>{decision === "bat" ? "Bat first" : "Bowl first"}</button>)}</div>}
        </div>}
      </section>
      <aside className="product-board wizard-summary">
        <small className="product-kicker">{step === 4 ? "Final review" : "Match setup"}</small><h2>{teamA.trim() || "Team A"} <small>vs</small> {teamB.trim() || "Team B"}</h2>
        <dl><div><dt>Format</dt><dd>{matchType} · {oversLabel} overs</dd></div><div><dt>Squads</dt><dd>{teamAPlayers.length + (commonPlayer ? 1 : 0)} and {teamBPlayers.length + (commonPlayer ? 1 : 0)} players</dd></div><div><dt>Scoring rules</dt><dd>{allowSolo ? "Solo batting enabled" : "Standard batting"}{commonPlayer ? " · Common player" : ""}</dd></div>{umpire1 && <div><dt>Umpire</dt><dd>{umpire1.name}</dd></div>}{matchTossWinner && <div><dt>Toss</dt><dd>{matchTossWinner}{matchTossDecision ? " elects to " + matchTossDecision : ""}</dd></div>}</dl>
      </aside>
    </div>
    <footer className="wizard-footer"><span>Step {step} of {totalSteps}</span>{step < totalSteps ?
      <button className="product-button product-button--primary" onClick={handleNext} disabled={!canAdvance}>Continue <ChevronRight size={17}/></button> :
      <button className="product-button product-button--primary" onClick={() => void handleStartMatch()} disabled={!matchTossDecision || isCreatingMatch}><Play size={16}/>{isCreatingMatch ? "Creating match…" : "Create and score"}</button>}</footer>
  </main>;
};

export default NewMatchPage;
