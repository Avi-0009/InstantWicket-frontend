import { useEffect, useState, useSyncExternalStore } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/useAuthStore";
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
      logout();
      window.location.assign("/auth?" + new URLSearchParams({ next: returnPath, expired: "1" }));
    }, Math.min(delay, 2147483647));
    return () => clearTimeout(timer);
  }, [ready, isAuthenticated, expiry, logout, returnPath]);
  if (!ready) return <RouteLoading/>;
  if (!isAuthenticated || !token) return <Navigate to={"/auth?" + new URLSearchParams({ next: returnPath })} replace/>;
  if (!expiry || expiry <= openedAt) return <Navigate to={"/auth?" + new URLSearchParams({ next: returnPath, expired: "1" })} replace/>;
  return children;
}
