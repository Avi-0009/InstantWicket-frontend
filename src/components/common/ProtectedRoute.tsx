import { useEffect, useState, useSyncExternalStore } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/useAuthStore";
import { notify } from "@/lib/notifications";
import { tokenExpiry } from "@/lib/authSession";
import RouteLoading from "./RouteLoading";

const subscribe = (listener: () => void) => useAuthStore.persist.onFinishHydration(listener);
const hydrated = () => useAuthStore.persist.hasHydrated();

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const ready = useSyncExternalStore(subscribe, hydrated, () => false);
  const { isAuthenticated, token, logout } = useAuthStore();
  const { pathname, search } = useLocation();
  const expiry = tokenExpiry(token);
  const [openedAt] = useState(Date.now);
  const returnPath = pathname + search;
  useEffect(() => {
    if (!ready || !isAuthenticated || !expiry) return;
    const delay = Math.max(0, expiry - Date.now());
    const timer = window.setTimeout(() => {
      if (useAuthStore.getState().token !== token) return;
      logout();
      notify.warning("Your session expired. Please sign in again.");
    }, Math.min(delay, 2147483647));
    return () => clearTimeout(timer);
  }, [ready, isAuthenticated, expiry, logout, token]);
  if (!ready) return <RouteLoading/>;
  // BrowserRouter updates history before React commits the transition. Do not
  // replace an explicit sign-out destination with a stale protected return path.
  if ((!isAuthenticated || !token) && window.location.pathname === "/auth") return <RouteLoading/>;
  if (!isAuthenticated || !token) return <Navigate to={"/auth?" + new URLSearchParams({ next: returnPath })} replace/>;
  if (!expiry || expiry <= openedAt) return <Navigate to={"/auth?" + new URLSearchParams({ next: returnPath, expired: "1" })} replace/>;
  return children;
}
