import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, NavLink, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import Notifications from "@/components/common/Notifications";
import RouteLoading from "@/components/common/RouteLoading";
import MainLayout from "./layouts/MainLayout";
import Dashboard from "./pages/Dashboard";
import AuthPage from "./pages/AuthPage";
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

// Extracted a small fallback component to utilize NavLink instead of Navigate redirect
const NotFoundFallback = () => (
  <main className="mx-auto grid min-h-[65vh] max-w-md content-center justify-items-start gap-4 p-6">
    <h1 className="text-4xl font-bold">Page not found</h1>
    <NavLink to="/" className="font-semibold text-accent-ink underline underline-offset-4">
      Back to home
    </NavLink>
  </main>
);

const App = () => {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <Notifications />
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            {/* PUBLIC ROUTES WITH NAVBAR */}
            <Route element={<MainLayout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/players" element={<PlayersListPage />} />
              <Route path="/player_stats/:id" element={<PlayerStatsPage />} />
              <Route path="/matches" element={<MatchesListPage />} />
              <Route path="/match/:id" element={<MatchDetailsPage />} />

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

            {/* Fallback for unknown routes using NavLink */}
            <Route path="*" element={<NotFoundFallback />} />
          </Routes>
        </Suspense>
      </MotionConfig>
    </BrowserRouter>
  );
};

export default App;
