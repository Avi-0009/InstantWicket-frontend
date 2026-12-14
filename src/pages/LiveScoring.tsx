import { useState, useEffect, useRef } from "react";
import { isAxiosError } from "axios";
import type { DeliveryReceipt } from "@/types/analytics";
import "@/styles/score-console.css";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, ChevronDown, CircleAlert, Lock } from "lucide-react";
import { AlertDialog, Dialog } from "radix-ui";
import { ProductLink, ProductState } from "@/components/common/ProductUI";
import { useSportQueue } from "@/hooks/useSportQueue";
import { confirmedDeliveryEvents, currentOverDeliveries, freeHitFromRecent } from "@/lib/sportEvents";
import { canScore } from "@/lib/matchday";
import type { Match } from "@/types/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../store/useAuthStore";
import { api } from "../Api/Auth";
import { notify } from "@/lib/notifications";
import { useOnline } from "@/hooks/useOnline";
import { usePageVisible } from "../hooks/usePageVisible";

import ScoringPad from "../components/scoring/ScoringPad";
import CustomDropdown from "../components/scoring/CustomDropdown";
import { FullScreenEvent } from "../components/scoring/FullScreenEvent";
import { WicketForm } from "../components/scoring/WicketForm";
import { DeclareModal } from "../components/scoring/DeclareModal";
import OverTimeline from "../components/scoring/OverTimeline";

export interface Player {
  id: string;
  name: string;
  is_retired?: boolean | null;
}

interface LiveStats {
  innings_status?: string;
  innings_no?: number;
  latest_extra_type?: string | null;
  latest_delivery_id?: string | null;
  latest_delivery_seq?: number | null;
  completion_reason?: string | null;
  next_free_hit?: boolean | null;
  innings_id: string;
  batting_team_id: string;
  bowling_team_id: string;
  legal_balls: number;
  current_score: number;
  wickets: number;
  striker_id?: string;
  striker_runs?: number;
  striker_balls?: number;
  striker_name?: string;
  non_striker_id?: string;
  non_striker_runs?: number;
  non_striker_balls?: number;
  non_striker_name?: string;
  bowler_id?: string;
  bowler_runs?: number;
  bowler_wickets?: number;
  bowler_name?: string;
  partnership_runs?: number;
  partnership_balls?: number;
  target_runs: number | null;
  recent_balls?: string[];
}

interface ScorecardItem {
  player_id: string;
  is_out: boolean;
  team_id?: string;
  batting_team_id?: string;
  innings_id?: string;
  balls_played?: number;
  runs_scored?: number;
  runs_conceded?: number;
  wickets_taken?: number;
  balls_bowled?: number;
}

interface BallPayload {
  request_id: string;
  expected_delivery_sequence?: number;
  boundary_runs: number;
  match_id: string;
  innings_id: string;
  over_number: number;
  ball_number: number;
  striker_id?: string;
  non_striker_id?: string;
  bowler_id?: string;
  is_legal_ball: boolean;
  runs_from_bat: number;
  extras: number;
  is_wicket: boolean;
  extra_type?: string;
  no_ball_extra_type?: "bye" | "leg_bye";
  wicket_type?: string;
  out_player_id?: string;
  fielder_id?: string;
  partnership_runs?: number;
  partnership_balls?: number;
}

function readPendingDelivery(matchId: string | undefined): BallPayload | null {
  if (!matchId) return null;
  try {
    const raw = sessionStorage.getItem("instantwicket-delivery-" + matchId);
    const delivery = raw ? JSON.parse(raw) as BallPayload : null;
    return delivery?.match_id === matchId && typeof delivery.request_id === "string" ? delivery : null;
  } catch { return null; }
}

function rememberPendingDelivery(matchId: string, delivery: BallPayload | null) {
  try {
    const key = "instantwicket-delivery-" + matchId;
    if (delivery) sessionStorage.setItem(key, JSON.stringify(delivery));
    else sessionStorage.removeItem(key);
  } catch { /* The in-memory lock remains available when browser storage is restricted. */ }
}

const LiveScoring = () => {
  const queryClient = useQueryClient();

  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();


  const [modifier, setModifier] = useState<import("@/components/scoring/ScoringPad").BallModifier | null>(
    null,
  );
  const [isCooldown, setIsCooldown] = useState(false);
  const mutationLock = useRef(false);
  const sheetTrigger = useRef<HTMLElement | null>(null);
  function rememberSheetTrigger() {
    sheetTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  function restoreSheetFocus(event: Event) {
    event.preventDefault();
    if (sheetTrigger.current?.isConnected) sheetTrigger.current.focus();
  }
  const { event, enqueue, advance } = useSportQueue();
  const [confirmFinal, setConfirmFinal] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismiss = (e: Event) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  const [activeStriker, setActiveStriker] = useState<Player | null>(null);
  const [activeNonStriker, setActiveNonStriker] = useState<Player | null>(null);
  const [activeBowler, setActiveBowler] = useState<Player | null>(null);
  const [previousBowlerId, setPreviousBowlerId] = useState<string | null>(null);

  const [isDeclareModalOpen, setIsDeclareModalOpen] = useState(false);
  const [legacyInningsDeclared, setIsInningsDeclared] = useState(false);
  const [pending, setPending] = useState(() => ({ matchId, delivery: readPendingDelivery(matchId) }));
  if (pending.matchId !== matchId) setPending({ matchId, delivery: readPendingDelivery(matchId) });
  const pendingDelivery = pending.matchId === matchId ? pending.delivery : null;
  const setPendingDelivery = (delivery: BallPayload | null) => {
    if (matchId) rememberPendingDelivery(matchId, delivery);
    setPending({ matchId, delivery });
  };
  const [showWicketForm, setShowWicketForm] = useState(false);
  const [showRetireForm, setShowRetireForm] = useState(false);
  const [abandon, setAbandon] = useState(false);
  const [award, setAward] = useState("");
  const [boardVersion, setBoardVersion] = useState("");

  const milestones = useRef<Record<string, number>>({});

  const isVisible = usePageVisible();
  const online = useOnline();

  const matchQuery = useQuery({
    queryKey: ["match", matchId],
    queryFn: async () => {
      const res = await api.get<{ match: Match }>(`/matches/${matchId}`);
      return res.data.match;
    },
    refetchInterval: (query) => isVisible && query.state.data?.status === "ongoing" ? 10000 : false,
  });

  // Once the match is finished nothing can change, so the three polls below
  // stop entirely. They also pause whenever the tab is backgrounded: this
  // screen is the app's heaviest traffic source and a phone left on it used
  // to fire ~60 requests a minute forever.
  const matchData = matchQuery.data;
  const livePollInterval = isVisible && matchData?.status === "ongoing" ? 3000 : false;

  const liveQuery = useQuery({
    queryKey: ["liveScoreboard", matchId],
    queryFn: async () => {
      const res = await api.get(`/scoring/live/${matchId}`);
      return res.data?.innings_id ? res.data as LiveStats : null;
    },
    refetchInterval: livePollInterval,
  });
  const liveStats = liveQuery.data?.innings_id ? liveQuery.data : null;
  const { refetch: refetchLiveStats } = liveQuery;
  const liveVersion = [liveStats?.innings_id,liveStats?.latest_delivery_seq,liveStats?.striker_id,liveStats?.non_striker_id,liveStats?.bowler_id,liveStats?.completion_reason].join("/");

  const isInningsDeclared = liveStats?.innings_status ? liveStats.innings_status === "completed" : legacyInningsDeclared;
  const isFreeHit = liveStats?.next_free_hit ?? freeHitFromRecent(liveStats?.recent_balls ?? []);

  const { data: scorecard = [] } = useQuery({
    queryKey: ["scorecard", matchId],
    queryFn: async () => {
      const res = await api.get(`/scoring/scorecard/${matchId}`);
      return (res.data.scorecard || []) as ScorecardItem[];
    },
    refetchInterval: livePollInterval,
  });

  useEffect(() => {
    if (!liveStats) return;
    const players = [
      [liveStats.striker_id, liveStats.striker_runs, liveStats.striker_name],
      [liveStats.non_striker_id, liveStats.non_striker_runs, liveStats.non_striker_name],
    ] as const;
    for (const [id, runs, name] of players) {
      if (!id || typeof runs !== "number") continue;
      const key = liveStats.innings_id + "/" + id;
      const prior = milestones.current[key];
      if (prior !== undefined) {
        const crossed = [100, 50, 30].find((n) => prior < n && runs >= n);
        if (crossed) notify.success(name + (crossed === 100 ? " reaches a century." : crossed === 50 ? " reaches fifty." : " reaches thirty."));
      }
      milestones.current[key] = Math.max(prior ?? 0, runs);
    }
  }, [liveStats]);

  const getBatterStats = (playerId?: string) => {
    if (!playerId || !liveStats) return { runs: 0, balls: 0 };
    if (playerId === liveStats.striker_id)
      return {
        runs: liveStats.striker_runs || 0,
        balls: liveStats.striker_balls || 0,
      };
    if (playerId === liveStats.non_striker_id)
      return {
        runs: liveStats.non_striker_runs || 0,
        balls: liveStats.non_striker_balls || 0,
      };
    return { runs: 0, balls: 0 };
  };

  const getActiveBowlerStats = (playerId?: string) => {
    if (!playerId) return { runs: 0, wickets: 0, balls: 0 };
    const stats = scorecard.find(
      (s: ScorecardItem) => s.player_id === playerId && s.team_id === liveStats?.bowling_team_id,
    );
    return {
      runs: stats?.runs_conceded || 0,
      wickets: stats?.wickets_taken || 0,
      balls: stats?.balls_bowled || 0,
    };
  };

  const teamAPlayers: Player[] = matchData?.team_a_players || [];
  const teamBPlayers: Player[] = matchData?.team_b_players || [];
  const tossWinnerBatting =
    matchData?.toss_decision === "bat"
      ? matchData?.toss_winner_team_id === matchData?.team_a_id
      : matchData?.toss_winner_team_id === matchData?.team_b_id;

  const teamAId = matchData?.team_a_id;
  const teamBId = matchData?.team_b_id;
  const expectedFirstInningsTeamId =
    matchData?.toss_decision === "bat"
      ? (matchData?.toss_winner_team_id ?? undefined)
      : matchData?.toss_winner_team_id === teamAId
        ? teamBId
        : teamAId;

  const targetRuns = liveStats?.target_runs ?? 0;
  const isSecondInnings = liveStats?.innings_no !== undefined ? liveStats.innings_no === 2 :
    targetRuns > 0 ||
    (liveStats?.batting_team_id && expectedFirstInningsTeamId && liveStats.batting_team_id !== expectedFirstInningsTeamId);

  const currentWickets = liveStats?.wickets || 0;
  const currentLegalBalls = liveStats?.legal_balls || 0;
  const currentTotalScore = liveStats?.current_score || 0;
  const isOversDone = (matchData?.overs_limit || 0) * 6 > 0 && currentLegalBalls >= (matchData?.overs_limit || 0) * 6;
  const isTargetReached = isSecondInnings && currentTotalScore >= targetRuns && targetRuns > 0;
  const hasInningsStarted = !!liveStats?.innings_id;
  const isCurrentInningsOver = hasInningsStarted && (isOversDone || isTargetReached || isInningsDeclared);
  const isPreparingSecondInnings = hasInningsStarted && isCurrentInningsOver && !isSecondInnings;
  const isTeamABatting = liveStats ? (liveStats.batting_team_id === teamAId) !== isPreparingSecondInnings : tossWinnerBatting;
  const currentBattingTeamId = isTeamABatting ? teamAId : teamBId;
  const battingSquad = isTeamABatting ? teamAPlayers : teamBPlayers;
  const bowlingSquad = isTeamABatting ? teamBPlayers : teamAPlayers;
  const batterOptions = battingSquad.filter(player => !player.is_retired && !scorecard.some(
    row => row.player_id === player.id && row.team_id === currentBattingTeamId && row.is_out,
  ));
  const isSoloBattingActive = !!matchData?.allow_solo_batting && batterOptions.length === 1;
  const eligibleBowlers = bowlingSquad.filter(player => player.id !== activeStriker?.id && player.id !== activeNonStriker?.id);
  const alternatives = eligibleBowlers.filter(player => player.id !== previousBowlerId);
  const bowlerOptions = alternatives.length ? alternatives : eligibleBowlers;
  const retiredBatters = (liveStats?.batting_team_id === teamAId ? teamAPlayers : teamBPlayers).filter(player => player.is_retired);
  const canReturnBatter = hasInningsStarted && (!isCurrentInningsOver || liveStats?.completion_reason === "retired_hurt");
  const canFinalizeResult = isSecondInnings && isCurrentInningsOver && (liveStats?.completion_reason !== "manual" || isTargetReached);
  const awardOptions = [...new Map([...teamAPlayers, ...teamBPlayers].map(player => [player.id, player])).values()];

  // Apply a new authoritative position before rendering any editable controls.
  // A draft wicket or extra belongs only to the position it was opened on.
  const position = [matchId, matchData?.status, liveVersion].join("/");
  const [positionWarning, setPositionWarning] = useState(false);
  if (matchData && liveQuery.isSuccess && boardVersion !== position) {
    setBoardVersion(position);
    setPositionWarning(Boolean(boardVersion && !isCooldown && (modifier || showWicketForm || showRetireForm || isDeclareModalOpen || confirmFinal)));
    setShowWicketForm(false);
    setShowRetireForm(false);
    setConfirmFinal(false);
    setIsDeclareModalOpen(false);
    setModifier(null);
    const innings = isPreparingSecondInnings ? null : liveStats;
    const striker = battingSquad.find(p => p.id === innings?.striker_id) ?? null;
    const partner = battingSquad.find(p => p.id === innings?.non_striker_id) ?? null;
    setActiveStriker(isSoloBattingActive ? striker ?? partner : striker);
    setActiveNonStriker(isSoloBattingActive ? null : partner);
    const endOfOver = innings && innings.legal_balls > 0 && innings.legal_balls % 6 === 0 &&
      (innings.latest_extra_type === undefined ? !/wd|nb/i.test(innings.recent_balls?.at(-1) ?? "")
        : innings.latest_extra_type !== "wide" && innings.latest_extra_type !== "no_ball");
    setPreviousBowlerId(endOfOver ? innings.bowler_id ?? null : null);
    setActiveBowler(endOfOver ? null : bowlingSquad.find(p => p.id === innings?.bowler_id) ?? null);
  }
  useEffect(() => {
    if (positionWarning) notify.warning("The score changed. Review the new position and select your action again.");
  }, [positionWarning, position]);
  const overs = Math.floor(currentLegalBalls / 6);
  const ballsInOver = currentLegalBalls % 6;
  const oversDisplay = Number(`${overs}.${ballsInOver}`);

  const formatTimelineBall = (ball: string) => {
    if (!ball) return "";
    let formatted = ball.toLowerCase();

    formatted = formatted.replace(/(\d+)(wd|nb)/g, (_match, num, type) => {
      const runs = parseInt(num, 10) - 1;
      return runs > 0 ? `${runs}${type}` : type;
    });

    formatted = formatted.replace(/^0(b|lb)/, "0");

    return formatted.toUpperCase();
  };

  const canUpdateScore = !!matchData && canScore(matchData, user?.id);
  const syncing = !!pendingDelivery || isCooldown || !online || liveQuery.isPending || liveQuery.fetchStatus === "paused" || liveQuery.isError;
  function beginMutation(reconciling = false) {
    if ((pendingDelivery && !reconciling) || mutationLock.current || !canUpdateScore || !online || liveQuery.isPending || liveQuery.fetchStatus === "paused" || liveQuery.isError) return false;
    mutationLock.current = true;
    setIsCooldown(true);
    return true;
  }
  function finishMutation() {
    mutationLock.current = false;
    setIsCooldown(false);
  }
  function invalidateFigures() {
    for (const key of ["matches", "homepageMatches", "playerHistory", "playerMatches"]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
    for (const key of ["match-analytics", "match-delivery-head", "match-delivery-older"]) {
      void queryClient.invalidateQueries({ queryKey: [key, matchId] });
    }
  }
  const handleStartInnings = async () => {
    if (!matchData?.toss_winner_team_id || !matchData.toss_decision || !activeStriker || !activeBowler || (!isSoloBattingActive && !activeNonStriker) || !beginMutation()) return;
    try {
      await api.post("/scoring/start", {
        match_id: matchId,
        batting_team_id: isTeamABatting ? matchData.team_a_id : matchData.team_b_id,
        bowling_team_id: isTeamABatting ? matchData.team_b_id : matchData.team_a_id,
        striker_id: activeStriker.id, non_striker_id: isSoloBattingActive ? null : activeNonStriker?.id, bowler_id: activeBowler.id,
        innings_no: isPreparingSecondInnings ? 2 : 1,
        target_runs: isPreparingSecondInnings ? currentTotalScore + 1 : null,
      });
      invalidateFigures();
      setIsInningsDeclared(false);
      await refetchLiveStats();
    } catch (err) {
      notify.apiError(err, "Could not confirm the innings start.");
      await refetchLiveStats();
    } finally { finishMutation(); }
  };
  const handleUndo = async () => {
    if (!liveStats?.latest_delivery_id || !matchId || !beginMutation()) return;
    try {
      await api.post("/scoring/undo/" + matchId, null, {
        params: { expected_delivery_id: liveStats.latest_delivery_id },
      });
      setModifier(null);
      invalidateFigures();
      setIsInningsDeclared(false);
      setPreviousBowlerId(null);
      await refetchLiveStats();
      await queryClient.invalidateQueries({ queryKey: ["scorecard", matchId] });
      await queryClient.invalidateQueries({ queryKey: ["match", matchId] });
      notify.success("Last ball undone.");
    } catch (err) {
      notify.apiError(err, "Could not confirm undo.");
      await Promise.all([refetchLiveStats(), queryClient.invalidateQueries({ queryKey: ["scorecard", matchId] })]);
    } finally { finishMutation(); }
  };

  const handleBall = (runs: number, isWicket = false, boundary = false) => {
    if (!hasInningsStarted) return notify.error("Innings has not started yet!");
    if (isCurrentInningsOver)
      return notify.error("The innings is already over!");
    if (
      !activeStriker ||
      (!isSoloBattingActive && !activeNonStriker) ||
      !activeBowler
    )
      return notify.warning("Assign your active players before scoring.");

    if (isWicket) {
      rememberSheetTrigger();
      setShowWicketForm(true);
      return;
    }
    void executeBallApi(runs, false, undefined, undefined, undefined, boundary);
  };

  const handleWicketSubmit = (
    wicketType: string,
    outBatterRole: "striker" | "non_striker",
    fielderId: string | null,
    runsCompleted: number,
  ) => {
    const exactOutPlayerId =
      outBatterRole === "striker" ? activeStriker?.id : activeNonStriker?.id;
    executeBallApi(
      runsCompleted,
      true,
      wicketType,
      exactOutPlayerId || undefined,
      fielderId || undefined,
    );
  };

  const executeBallApi = async (
    runs: number,
    isWicket: boolean,
    wicketType?: string,
    outPlayerId?: string,
    fielderId?: string,
    boundary = false,
  ) => {
    if (!liveStats || !matchId || !beginMutation()) return;

    let isLegal = true,
      runsFromBat = runs,
      extras = 0,
      extraType: string | undefined = undefined;

    if (modifier === "WD") {
      isLegal = false;
      runsFromBat = 0;
      extras = runs + 1;
      extraType = "wide";
    } else if (modifier === "NB") {
      isLegal = false;
      runsFromBat = runs;
      extras = 1;
      extraType = "no_ball";
    } else if (modifier === "NB_BYE" || modifier === "NB_LB") {
      isLegal = false;
      runsFromBat = 0;
      extras = runs + 1;
      extraType = "no_ball";
    } else if (modifier === "BYE") {
      isLegal = true;
      runsFromBat = 0;
      extras = runs;
      extraType = "bye";
    } else if (modifier === "LB") {
      isLegal = true;
      runsFromBat = 0;
      extras = runs;
      extraType = "leg_bye";
    }

    if (isWicket && (modifier === "BYE" || modifier === "LB") && extras === 0) extraType = undefined;

    const totalRunsScored = runsFromBat + extras;

    const currentPartnershipRuns =
      (liveStats.partnership_runs || 0) + totalRunsScored;
    const currentPartnershipBalls =
      (liveStats.partnership_balls || 0) + (isLegal ? 1 : 0);

    const payload: BallPayload = {
      request_id: crypto.randomUUID(),
      expected_delivery_sequence: liveStats.latest_delivery_seq ?? 0,
      boundary_runs: boundary ? runsFromBat : 0,
      match_id: matchId,
      innings_id: liveStats.innings_id,
      over_number: overs,
      ball_number: ballsInOver + 1,
      striker_id: activeStriker?.id,
      non_striker_id: isSoloBattingActive ? undefined : activeNonStriker?.id,
      bowler_id: activeBowler?.id,
      is_legal_ball: isLegal,
      runs_from_bat: runsFromBat,
      extras: extras,
      is_wicket: isWicket,
      partnership_runs: isWicket ? 0 : currentPartnershipRuns,
      partnership_balls: isWicket ? 0 : currentPartnershipBalls,
    };

    if (extraType) payload.extra_type = extraType;
    if (runs > 0 && (modifier === "NB_BYE" || modifier === "NB_LB")) payload.no_ball_extra_type = modifier === "NB_BYE" ? "bye" : "leg_bye";
    if (wicketType) payload.wicket_type = wicketType;
    if (isWicket && outPlayerId) payload.out_player_id = outPlayerId;
    if (fielderId) payload.fielder_id = fielderId;

    try {
      if (liveStats.innings_status) rememberPendingDelivery(matchId, payload);
      const { data } = await api.post<{ receipt?: DeliveryReceipt }>("/scoring/ball", payload);
      rememberPendingDelivery(matchId, null);
      if (!data.receipt?.undone && !data.receipt?.replayed) enqueue(confirmedDeliveryEvents(payload.boundary_runs, isWicket, extraType, isFreeHit));
      setModifier(null);
      if (isWicket) setShowWicketForm(false);
      await refetchLiveStats();
      invalidateFigures();
      void queryClient.invalidateQueries({ queryKey: ["scorecard", matchId] });

    } catch (err) {
      // The API now returns 409 with a reason (innings over, side all out)
      // rather than a bare 500, so show what it said.
      if (liveStats.innings_status && (!isAxiosError(err) || !err.response || err.response.status === 408 || err.response.status >= 500)) {
        setPendingDelivery(payload);
        notify.warning("Delivery unconfirmed. Check its status before scoring again.");
      } else {
        rememberPendingDelivery(matchId, null);
        notify.apiError(err, "Delivery unconfirmed. Refresh the score before trying again.");
      }
      await refetchLiveStats();
    } finally { finishMutation(); }
  };

  const reconcileDelivery = async (resubmit: boolean) => {
    if (!pendingDelivery || !beginMutation(true)) return;
    try {
      const receipt = resubmit ?
        (await api.post<{receipt: DeliveryReceipt}>("/scoring/ball", pendingDelivery)).data.receipt :
        (await api.get<DeliveryReceipt>("/scoring/innings/" + pendingDelivery.innings_id + "/requests/" + pendingDelivery.request_id)).data;
      if (!receipt?.delivery_id) {
        notify.warning("The delivery is still unconfirmed. Check its status again.");
        return;
      }
      setPendingDelivery(null);
      setModifier(null);
      setShowWicketForm(false);
      const refreshed = await refetchLiveStats();
      invalidateFigures();
      void queryClient.invalidateQueries({ queryKey: ["scorecard", matchId] });
      notify.success(receipt.undone ? "The delivery was recorded and subsequently undone." : "The delivery is recorded.");
      if (resubmit && !receipt.replayed && !receipt.undone) {
        enqueue(confirmedDeliveryEvents(pendingDelivery.boundary_runs, pendingDelivery.is_wicket, pendingDelivery.extra_type, isFreeHit));
      }
      if (refreshed.isError) notify.warning("Live score could not be refreshed.");
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      if (status === 404 && !resubmit) notify.info("The server has no receipt yet. You can check again or resend the same request safely.");
      else if (status === 409) {
        await refetchLiveStats();
        setPendingDelivery(null);
        notify.apiError(err, "The delivery could not be applied to the current score.");
      } else notify.apiError(err, "Could not verify the delivery yet.");
    } finally { finishMutation(); }
  };

  const confirmDeclare = async () => {
    if (!liveStats || !beginMutation()) return;
    try {
      await api.post("/scoring/innings/" + liveStats.innings_id + "/complete");
      invalidateFigures();
      setModifier(null);
      setIsInningsDeclared(true);
      setIsDeclareModalOpen(false);
      await refetchLiveStats();
    } catch (err) {
      notify.apiError(err, "Could not confirm the innings end.");
      await refetchLiveStats();
    } finally { finishMutation(); }
  };
  const handleFinalizeMatch = async () => {
    if (!beginMutation()) return;
    try {
      await api.post("/scoring/match/" + matchId + "/complete", { abandon, player_of_match_id: !abandon && award ? award : undefined });
      setConfirmFinal(false);
      void queryClient.invalidateQueries({ queryKey: ["match", matchId] });
      invalidateFigures();
      for (const key of ["playerStats", "allPlayerStats", "searchPlayerStats", "setup-player-search"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      navigate("/match/" + matchId);
    } catch (err) {
      notify.apiError(err, "Could not confirm match completion.");
      void matchQuery.refetch();
    } finally { finishMutation(); }
  };

  const changeRetirement = async (player: Player, returning: boolean) => {
    if (!liveStats || !beginMutation()) return;
    try {
      await api.post("/scoring/innings/" + liveStats.innings_id + "/retirement", {
        player_id: player.id, return: returning, expected_delivery_sequence: liveStats.latest_delivery_seq ?? 0,
      });
      invalidateFigures();
      setShowRetireForm(false);
      await Promise.all([refetchLiveStats(), matchQuery.refetch()]);
    } catch (error) {
      notify.apiError(error, "Batter availability could not be saved.");
      await refetchLiveStats();
    } finally { finishMutation(); }
  };

  const submitRetirement = (event: import("react").FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (!(submitter instanceof HTMLButtonElement)) return;
    const returning = submitter.name === "return";
    const player = (returning ? retiredBatters : [activeStriker, activeNonStriker]).find(candidate => candidate?.id === submitter.value);
    if (player) void changeRetirement(player, returning);
  };

  if (!matchData) return <main className="product-page"><ProductState title={matchQuery.isPending ? "Opening scoring console" : "Match unavailable"} busy={matchQuery.isPending} retry={matchQuery.isError ? () => void matchQuery.refetch() : undefined}/><ProductLink to="/matches">Back to matches</ProductLink></main>;
  const currentBowlerStats = getActiveBowlerStats(activeBowler?.id || liveStats?.bowler_id);
  const teamName = liveStats?.batting_team_id === teamAId ? matchData.team_a_name : matchData.team_b_name;
  const deliveryTimeline = currentOverDeliveries(liveStats?.recent_balls ?? [], currentLegalBalls);
  const chasing = hasInningsStarted && isSecondInnings && targetRuns > 0;
  const needed = Math.max(0, targetRuns - currentTotalScore);
  const remaining = Math.max(0, matchData.overs_limit * 6 - currentLegalBalls);
  const showPad = canUpdateScore && hasInningsStarted && !isCurrentInningsOver;
  const syncText = pendingDelivery ? "Delivery unconfirmed" : isCooldown ? "Saving…" : !online || liveQuery.fetchStatus === "paused" ? "Offline" : liveQuery.isError ? "Score unavailable" : liveQuery.isFetching ? "Checking score…" : liveQuery.isSuccess ? "Synced" : "Connecting…";
  const needsAssignments = !activeStriker || (!isSoloBattingActive && !activeNonStriker) || !activeBowler;
  const starting = !hasInningsStarted || isPreparingSecondInnings;
  const editablePlayers = <div className="score-selection">
    {(starting || !liveStats?.striker_id) && <CustomDropdown label="Striker" placeholder="Choose striker" value={activeStriker?.id ?? ""} options={batterOptions.filter((p) => p.id !== activeNonStriker?.id && p.id !== activeBowler?.id)} onChange={(id) => setActiveStriker(battingSquad.find((p) => p.id === id) ?? null)}/>}
    {!isSoloBattingActive && (starting || !liveStats?.non_striker_id) && <CustomDropdown label="Non-striker" placeholder="Choose non-striker" value={activeNonStriker?.id ?? ""} options={batterOptions.filter((p) => p.id !== activeStriker?.id && p.id !== activeBowler?.id)} onChange={(id) => setActiveNonStriker(battingSquad.find((p) => p.id === id) ?? null)}/>}
    {(starting || !liveStats?.bowler_id || previousBowlerId) && <CustomDropdown label="Bowler" placeholder="Choose bowler" value={activeBowler?.id ?? ""} options={bowlerOptions} onChange={(id) => setActiveBowler(bowlingSquad.find((p) => p.id === id) ?? null)}/>}
    {!bowlerOptions.length && <p>No opposing player can bowl with these batters at the crease.</p>}
    {previousBowlerId && alternatives.length > 0 && <p>Choose a different bowler for the next over.</p>}

  </div>;

  return <main className="product-page score-console" data-pad={showPad}>
    <FullScreenEvent event={event} onComplete={advance}/>
    <DeclareModal busy={syncing} isOpen={isDeclareModalOpen && hasInningsStarted && !isCurrentInningsOver} score={currentTotalScore} wickets={currentWickets} overs={oversDisplay} onConfirm={confirmDeclare} onCancel={() => setIsDeclareModalOpen(false)}/>
    <header className="score-toolbar">
      <button className="product-button" aria-label="Back to match" onClick={() => navigate("/match/" + matchId)}><ChevronLeft size={19}/></button>
      <div><h1>Live scoring</h1><small role="status" data-synced={syncText === "Synced"}>{syncText}</small></div>
      {canUpdateScore && <details className="score-menu" ref={menu}
        onKeyDown={e => {
          if (e.key === "Escape" && e.currentTarget.open) {
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }
        }}
        onClick={e => {
          if ((e.target as Element).closest("button")) {
            e.currentTarget.open = false;
            const trigger = e.currentTarget.querySelector("summary");
            trigger?.focus();
            sheetTrigger.current = trigger;
          }
        }}><summary aria-label="Match controls">Controls <ChevronDown size={14}/></summary><div>
        {hasInningsStarted && !isCurrentInningsOver && <button onClick={() => { rememberSheetTrigger(); setShowRetireForm(true); }} disabled={syncing}>Retire batter</button>}
        {hasInningsStarted && !isCurrentInningsOver && <button onClick={() => setIsDeclareModalOpen(true)} disabled={syncing}>End innings</button>}
        {canReturnBatter && retiredBatters.length > 0 && <button onClick={() => { rememberSheetTrigger(); setShowRetireForm(true); }} disabled={syncing}>Return a retired batter</button>}
        <button onClick={() => { rememberSheetTrigger(); setAbandon(true); setConfirmFinal(true); }} disabled={syncing}>Abandon match</button>
      </div></details>}
    </header>
    <div className="score-desktop">
      <div>
        <section className="product-board score-board" aria-label="Scoreboard">
          <div className="score-board-top"><span className="product-kicker">{matchData.status === "completed" ? "Final score" : hasInningsStarted ? (isSecondInnings ? "Second innings" : "First innings") : "Before play"}</span><span>{matchData.overs_limit}-over match</span></div>
          <h2>{hasInningsStarted ? teamName : matchData.team_a_name + " vs " + matchData.team_b_name}</h2>
          <div className="score-board-main"><strong>{hasInningsStarted ? currentTotalScore + "/" + currentWickets : "—"}</strong><div><span>{hasInningsStarted ? overs + "." + ballsInOver + " / " + matchData.overs_limit + " overs" : "Innings not started"}</span>{hasInningsStarted && currentLegalBalls > 0 && <span>Run rate {(currentTotalScore * 6 / currentLegalBalls).toFixed(2)}</span>}</div></div>
          {chasing && <div className="score-chase"><strong>{needed} needed off {remaining} balls</strong><span>Target {targetRuns}{remaining > 0 ? " · Required rate " + (needed * 6 / remaining).toFixed(2) : ""}</span><progress aria-label="Chase progress" max={targetRuns} value={Math.min(currentTotalScore, targetRuns)}/></div>}
        </section>
        {liveQuery.isError && <ProductState title="Could not synchronize the score" detail="Refresh the score before recording a delivery." retry={() => void refetchLiveStats()}/>}
        {hasInningsStarted && <section className="product-section score-field" aria-label="Players on the field">
          <div className="product-section-head"><h2>At the crease</h2>{isSoloBattingActive && <small>Solo batting</small>}</div>
          <div className="score-batters">
            <div><small>Striker</small><strong>{activeStriker?.name || liveStats?.striker_name || "Unassigned"}</strong><span>{activeStriker || liveStats?.striker_id ? getBatterStats(activeStriker?.id || liveStats?.striker_id).runs + " (" + getBatterStats(activeStriker?.id || liveStats?.striker_id).balls + ")" : "—"}</span></div>
            {!isSoloBattingActive && <div><small>Non-striker</small><strong>{activeNonStriker?.name || liveStats?.non_striker_name || "Unassigned"}</strong><span>{activeNonStriker || liveStats?.non_striker_id ? getBatterStats(activeNonStriker?.id || liveStats?.non_striker_id).runs + " (" + getBatterStats(activeNonStriker?.id || liveStats?.non_striker_id).balls + ")" : "—"}</span></div>}
          </div>
          <div className="score-bowler"><span><small>Bowler</small><strong>{activeBowler?.name || liveStats?.bowler_name || "Unassigned"}</strong></span><strong>{activeBowler || liveStats?.bowler_id ? currentBowlerStats.wickets + "/" + currentBowlerStats.runs + " · " + Math.floor(currentBowlerStats.balls / 6) + "." + currentBowlerStats.balls % 6 + " ov" : "—"}</strong></div>
          {showPad && needsAssignments && <div className="score-player-control"><fieldset disabled={syncing}><legend>Assign active players</legend>{editablePlayers}</fieldset></div>}
        </section>}
      </div>
      <div className="score-side">
        {hasInningsStarted && <section className="product-section"><h2>Current over</h2><OverTimeline recentBalls={deliveryTimeline.map(formatTimelineBall)}/></section>}
        {canUpdateScore && pendingDelivery && <section className="product-section" aria-label="Unconfirmed delivery">
          <h2>Check the last delivery</h2>
          <p>Confirm whether the server recorded the delivery before entering another one.</p>
          <div className="product-actions">
            <button type="button" className="product-button product-button--primary" onClick={() => void reconcileDelivery(false)} disabled={isCooldown || !online || liveQuery.isError || liveQuery.isPending}>Check delivery</button>
            <button type="button" className="product-button" onClick={() => void reconcileDelivery(true)} disabled={isCooldown || !online || liveQuery.isError || liveQuery.isPending}>Resend same delivery</button>
          </div>
        </section>}
        {showPad && <div className="score-pad-position"><ScoringPad canUndo={!!liveStats?.latest_delivery_id} needsAssignments={needsAssignments} onScore={handleBall} modifier={modifier} setModifier={setModifier} isFreeHit={isFreeHit} onUndo={() => void handleUndo()} isCooldown={syncing}/></div>}
        {!canUpdateScore && <section className="product-section"><Lock size={18}/><h2>Read-only match</h2><ProductLink to={"/match/" + matchId}>Open match centre</ProductLink></section>}
        {canUpdateScore && !showPad && <section className="product-section score-end-stage">
          <h2>{!hasInningsStarted ? "Start play" : isSecondInnings ? "Chase finished" : "Innings break"}</h2>
          {starting && <fieldset disabled={syncing}>{editablePlayers}</fieldset>}
          {!hasInningsStarted && (!matchData.toss_winner_team_id || !matchData.toss_decision) ? <p>Toss details are needed before scoring can start.</p> :
            hasInningsStarted && isSecondInnings ? (canFinalizeResult ? <button className="product-button product-button--primary" onClick={() => { rememberSheetTrigger(); setAbandon(false); setConfirmFinal(true); }} disabled={syncing}>Finalize match</button> : <p>The chase ended early. Undo the last ball to resume play, or abandon the match without a result.</p>) :
            <button className="product-button product-button--primary" onClick={() => void handleStartInnings()} disabled={syncing || needsAssignments}>{isPreparingSecondInnings ? "Start second innings" : "Start first innings"}</button>}
          {hasInningsStarted && <button className="product-button" onClick={() => void handleUndo()} disabled={syncing || !liveStats?.latest_delivery_id}>Undo ball</button>}
        </section>}
      </div>
    </div>
    <Dialog.Root open={!pendingDelivery && (showWicketForm || showRetireForm)} onOpenChange={(open) => { if (!open && !isCooldown) { setShowWicketForm(false); setShowRetireForm(false); } }}>
      <Dialog.Portal><Dialog.Overlay className="product-overlay"/><Dialog.Content className="product-dialog score-sheet" onCloseAutoFocus={restoreSheetFocus}>
        <Dialog.Title>{showWicketForm ? "Record a wicket" : "Batter availability"}</Dialog.Title><Dialog.Description>{showWicketForm ? "Choose the dismissal and confirm the delivery." : "Select the batter to leave the crease."}</Dialog.Description>
        {showWicketForm ? <fieldset disabled={syncing}><WicketForm availableFielders={bowlingSquad.filter((p) => p.id !== activeStriker?.id && p.id !== activeNonStriker?.id)} onSubmit={handleWicketSubmit} onCancel={() => setShowWicketForm(false)} isSoloBattingActive={!!isSoloBattingActive} modifier={modifier} isFreeHit={isFreeHit}/></fieldset> :
          <form className="product-actions" onSubmit={submitRetirement}>
            {!isCurrentInningsOver && [activeStriker, activeNonStriker].filter((p): p is Player => !!p).map(p => <button type="submit" className="product-button" key={p.id} disabled={syncing} name="retire" value={p.id}>Retire {p.name}</button>)}
            {retiredBatters.map(p => <button type="submit" className="product-button" key={p.id} disabled={syncing} name="return" value={p.id}>Return {p.name}</button>)}
            <Dialog.Close type="button" className="product-button">Cancel</Dialog.Close></form>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
    <AlertDialog.Root open={confirmFinal} onOpenChange={(open) => { if (!isCooldown) setConfirmFinal(open); }}>
      <AlertDialog.Portal><AlertDialog.Overlay className="product-overlay"/><AlertDialog.Content className="product-dialog score-sheet" onCloseAutoFocus={restoreSheetFocus}>
        <CircleAlert size={22}/><AlertDialog.Title>{abandon ? "Abandon this match?" : "Finalize this match?"}</AlertDialog.Title><AlertDialog.Description>{abandon ? "Keep the recorded scorecard and close the match with no result or career totals." : "Save the result and update career statistics. Scoring and undo will close."}</AlertDialog.Description>
        {!abandon && <label className="fixture-field">Player of the match (optional)<select value={award} onChange={e => setAward(e.target.value)}><option value="">No award</option>{awardOptions.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <div className="product-actions"><AlertDialog.Cancel className="product-button" disabled={isCooldown}>Cancel</AlertDialog.Cancel><button className="product-button product-button--primary" disabled={syncing} onClick={() => void handleFinalizeMatch()}>{isCooldown ? "Saving…" : abandon ? "Abandon match" : "Finalize match"}</button></div>
      </AlertDialog.Content></AlertDialog.Portal>
    </AlertDialog.Root>
  </main>;
};

export default LiveScoring;
