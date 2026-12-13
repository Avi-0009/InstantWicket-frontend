import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronRight, CircleAlert, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { canScore, getChase, isUnderway, matchResult, matchTeams, statusLabel, type MatchTeam } from "@/lib/matchday";
import type { LiveScoreboard, Match } from "@/types/api";
import { getInitials, getOvers } from "@/utils/helpers";

export type FeedState = "loading" | "error" | "offline" | "empty";

export function MatchStatusChip({ match, board }: { match: Match; board?: LiveScoreboard | null }) {
  const live = match.status === "ongoing" && (isUnderway(match) || !!board);
  return <span className="mm-status" data-live={live} data-status={match.status}>
    {live && <span aria-hidden="true" />}
    {live ? "Live" : statusLabel(match)}
  </span>;
}

const format = (match: Match) => `${match.overs_limit} ${match.overs_limit === 1 ? "over" : "overs"}`;

function TeamScore({ team, animate }: { team: MatchTeam; animate?: boolean }) {
  const reducedMotion = useReducedMotion();
  const known = team.hasInnings && team.runs !== null;
  if (!known) return (
    <span className="mm-score">
      <span className="mm-tally mm-tally--pending" aria-hidden="true">—</span>
      <small>Yet to bat</small>
    </span>
  );

  return (
    <span className="mm-score">
      <motion.span
        key={`${team.runs}/${team.wickets}`}
        className="mm-tally"
        initial={animate && !reducedMotion ? { opacity: 0.6, y: -3 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.17 }}
        aria-label={`${team.runs} runs${team.wickets !== null ? ` for ${team.wickets} wickets` : ""}`}
      >
        {team.runs}{team.wickets !== null && <span>/{team.wickets}</span>}
      </motion.span>
      {team.balls !== null && <small>{getOvers(team.balls)} ov</small>}
    </span>
  );
}

function Teams({ teams, featured }: { teams: MatchTeam[]; featured?: boolean }) {
  return (
    <div className="mm-teams">
      {teams.map((team, index) => (
        <div className="mm-team" key={team.id}>
          <span className="mm-team-mark" data-side={index} aria-hidden="true">{getInitials(team.name)}</span>
          <span className="mm-team-name">{team.name}</span>
          <TeamScore team={team} animate={featured} />
        </div>
      ))}
    </div>
  );
}

export function FeaturedMatch({ match, board, userId }: { match: Match; board?: LiveScoreboard | null; userId?: string }) {
  const isScorer = canScore(match, userId);
  const underway = isUnderway(match) || !!board;
  const live = match.status === "ongoing" && underway;
  const teams = matchTeams(match, board);
  const battingTeam = board && teams.find(({ id }) => id === board.batting_team_id);
  const chase = live ? getChase(match, board) : null;
  const action = isScorer ? underway ? "Resume scoring" : "Open scorer" :
    match.status === "completed" ? "View scorecard" : live ? "Watch live" : "Match details";
  const innings = match.status === "completed" ? matchResult(match) :
    live ? (chase ? "2nd innings" : "1st innings") : null;

  return (
    <section className="mm-feature" aria-label="Featured match">
      <div className="mm-feature-meta">
        <MatchStatusChip match={match} board={board} />
        <span>{format(match)} match</span>
      </div>
      <Teams teams={teams} featured />
      {(innings || battingTeam) && (
        <div className="mm-innings">
          <span>{innings}</span>
          {live && battingTeam && <span>{battingTeam.name} batting</span>}
        </div>
      )}
      {chase && (
        <div className="mm-chase">
          <div className="mm-chase-copy">
            <span>Target {chase.target}</span>
            <strong>{chase.needed > 0 ? `${chase.needed} ${chase.needed === 1 ? "run" : "runs"} needed` : "Target reached"}</strong>
          </div>
          <progress value={chase.progress} max={1} aria-label="Runs towards chase target" />
          <small>{chase.remaining} legal {chase.remaining === 1 ? "ball" : "balls"} remaining</small>
        </div>
      )}
      <Link to={isScorer ? `/matches/${match.id}/score` : `/match/${match.id}`} className="mm-yellow-action mm-feature-action">
        <span>{action}</span><ArrowRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

const notices: Record<FeedState, string> = {
  loading: "Loading matches…",
  error: "Could not load matches.",
  offline: "You’re offline.",
  empty: "No matches in this view.",
};

export function FeedNotice({ kind, onRetry, emptyTitle, emptyDetail }: { kind: FeedState; onRetry?: () => void; emptyTitle?: string; emptyDetail?: string }) {
  if (kind === "loading") {
    return (
      <div className="mm-feed-skeleton" role="status" aria-label={notices.loading}>
        {[1, 2, 3].map((row) => <div key={row}><i /><i /><i /></div>)}
      </div>
    );
  }
  return (
    <div className="mm-feed-notice">
      {kind === "error" && <CircleAlert size={18} aria-hidden="true" />}
      <div>
        <strong>{kind === "empty" ? emptyTitle ?? notices[kind] : notices[kind]}</strong>
        {kind === "empty" && emptyDetail && <p>{emptyDetail}</p>}
        {kind === "offline" && <p>Scores will refresh when you reconnect.</p>}
      </div>
      {kind === "error" && onRetry && (
        <button className="mm-text-action" type="button" onClick={onRetry}>Retry <RefreshCw size={14} aria-hidden="true" /></button>
      )}
    </div>
  );
}

export function StandbyFeature({ kind, userId, onRetry }: { kind: FeedState; userId?: string; onRetry: () => void }) {
  return (
    <section className="mm-feature mm-feature--standby" aria-label="Featured match">
      {kind === "loading" ? (
        <div className="mm-feature-skeleton" role="status" aria-label="Loading featured match"><i /><i /><i /><i /></div>
      ) : (
        <>
          <h2>{kind === "empty" ? userId ? "Your next match starts here" : "Make it your matchday" : notices[kind]}</h2>
          {kind === "empty" && <p>{userId ? "Host a match or get assigned as umpire to see it here." : "Sign in for your matchday, or browse public scores in All matches."}</p>}
          {kind === "empty" && <Link className="mm-yellow-action" to={userId ? "/new-match" : "/auth"}>{userId ? "New match" : "Sign in"} <ArrowRight size={17} aria-hidden="true" /></Link>}
          {kind === "error" && <button type="button" onClick={onRetry} className="mm-yellow-action">Retry <RefreshCw size={15} aria-hidden="true" /></button>}
          {kind === "offline" && <p>Scores will refresh when you reconnect.</p>}
        </>
      )}
    </section>
  );
}

export function MatchFeedRow({ match }: { match: Match }) {
  return (
    <li className="mm-feed-item">
      <Link to={`/match/${match.id}`} className="mm-feed-link" aria-label={`View ${match.team_a_name} against ${match.team_b_name}`}>
        <div className="mm-feed-match">
          <div className="mm-feed-meta">
            <MatchStatusChip match={match} />
            <span>{match.status === "completed" ? matchResult(match) : format(match)}</span>
          </div>
          <Teams teams={matchTeams(match)} />
        </div>
        <ChevronRight className="mm-feed-arrow" size={18} aria-hidden="true" />
      </Link>
    </li>
  );
}
