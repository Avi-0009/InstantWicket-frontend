import { Suspense, lazy, useLayoutEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigationType } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import Notifications from "@/components/common/Notifications";
import RouteLoading from "@/components/common/RouteLoading";
import MainLayout from "./layouts/MainLayout";
import Dashboard from "./pages/Dashboard";
import AuthPage from "./pages/AuthPage";
import { ProductLink } from "@/components/common/ProductUI";
import ProtectedRoute from "./components/common/ProtectedRoute";

/**
 * The landing screens ship in the main bundle; everything else is split out.
 * The whole app was previously one ~890 kB chunk, so a visitor opening the
 * dashboard downloaded Chart.js and every scoring screen before seeing
 * anything.
 */
const LiveScoring = lazy(() => import("./pages/LiveScoring"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const PlayerStatsPage = lazy(() => import("./pages/PlayerStatsPage"));
const PlayersListPage = lazy(() => import("./pages/PlayerListPage"));
const MatchesListPage = lazy(() => import("./pages/MatchesListPage"));
const MatchDetailsPage = lazy(() => import("./pages/MatchDetailsPage"));
const NewMatchPage = lazy(() => import("./pages/NewMatchPage"));
const MotionReview = import.meta.env.DEV ? lazy(() => import("./pages/MotionReview")) : null;


const NotFoundFallback = () => (
  <main className="product-page not-found"><section className="product-board"><div className="product-kicker">InstantWicket · 404</div><h1>Off the pitch</h1><p>We could not find this page. Return to Matchday or pick up a live match.</p></section><div className="product-actions"><ProductLink to="/">Back to Matchday</ProductLink><ProductLink to="/matches">Browse matches</ProductLink></div></main>
);

function RoutePosition() {
  const { pathname } = useLocation();
  const action = useNavigationType();
  useLayoutEffect(() => {
    if (action !== "POP") window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, action]);
  return null;
}

const App = () => {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <RoutePosition />
        <Notifications />
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            {/* PUBLIC ROUTES WITH NAVBAR */}
            <Route element={<MainLayout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/players" element={<PlayersListPage />} />
              <Route path="/player_stats/:id" element={<PlayerStatsPage />} />
              <Route path="/profile" element={<ProtectedRoute><PlayerStatsPage personal /></ProtectedRoute>} />
              <Route path="/matches" element={<MatchesListPage />} />
              <Route path="/match/:id" element={<MatchDetailsPage />} />
              <Route path="*" element={<NotFoundFallback />} />

              {/* PROTECTED ROUTE WITH NAVBAR (Settings) */}
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* PUBLIC ROUTE (Auth/Login) */}
            <Route path="/auth" element={<AuthPage />} />
            {MotionReview && <Route path="/__review/motion" element={<MotionReview />} />}

            {/* PROTECTED ROUTES WITHOUT NAVBAR (Full Screen Actions) */}
            <Route
              path="/new-match"
              element={
                <ProtectedRoute>
                  <NewMatchPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/match/live"
              element={
                <ProtectedRoute>
                  <Navigate to="/matches" replace />
                </ProtectedRoute>
              }
            />
            {/* Scoring is a privileged action; this route was public while its
              twin /match/live was protected. */}
            <Route
              path="/matches/:matchId/score"
              element={
                <ProtectedRoute>
                  <LiveScoring />
                </ProtectedRoute>
              }
            />

          </Routes>
        </Suspense>
      </MotionConfig>
    </BrowserRouter>
  );
};

export default App;
