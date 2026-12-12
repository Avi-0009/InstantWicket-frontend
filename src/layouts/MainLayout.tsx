import { Suspense } from "react";
import { CircleUserRound, House, Plus, Trophy, Users } from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AppearanceMenu } from "@/components/common/ThemePicker";
import RouteLoading from "@/components/common/RouteLoading";
import { MobileNavigation } from "@/components/navigation/MobileNavigation";
import { useAuthStore } from "@/store/useAuthStore";
import { useNavigationPreference } from "@/store/useNavigationPreference";
import { usePlayerStats } from "@/hooks/usePlayerQueries";
import { getInitials } from "@/utils/helpers";
import "@/styles/matchday.css";
import "@/styles/mobile-navigation.css";
import "@/styles/product.css";

const destinations = [
  { label: "Home", path: "/", icon: House },
  { label: "Matches", path: "/matches", icon: Trophy },
  { label: "Players", path: "/players", icon: Users },
  { label: "Profile", path: "/profile", icon: CircleUserRound },
] as const;

export default function MainLayout() {
  const profile = useAuthStore((state) => state.isAuthenticated ? state.user : null);
  const navigationStyle = useNavigationPreference((state) => state.style);
  const { pathname } = useLocation();
  const accountPath = profile ? "/settings" : "/auth";
  const accountLabel = profile ? "Settings" : "Sign in";
  const { data: ownPlayer } = usePlayerStats(profile?.id);
  const publicProfile = pathname.startsWith("/player_stats/");
  const profileIdentifier = pathname.split("/")[2];
  const ownProfile = publicProfile && !!ownPlayer && (profileIdentifier === ownPlayer.id || profileIdentifier === profile?.id);
  const accountIcon = profile
    ? <span className="court-avatar" aria-hidden="true">{getInitials(profile.name)}</span>
    : <CircleUserRound aria-hidden="true" size={18} />;

  function navItem({ label, path, icon: Icon }: (typeof destinations)[number]) {
    const relatedPage = (path === "/matches" && pathname.startsWith("/match/")) ||
      (path === "/players" && publicProfile && !ownProfile) || (path === "/profile" && ownProfile);
    return (
      <Link key={path} to={path} className="court-nav-link"
        aria-current={relatedPage ? "location" : pathname === path ? "page" : undefined}>
        <Icon aria-hidden="true" size={18} />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <div className="app-shell court-shell" data-navigation={navigationStyle}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="court-header">
        <div className="court-header-inner">
          <Link to="/" className="court-brand" aria-label="InstantWicket home">
            <span className="brand-stumps court-brand-mark" aria-hidden="true"><span /><span /><span /></span>
            <span>InstantWicket</span>
          </Link>
          <nav aria-label="Main navigation" className="court-desktop-nav">
            {destinations.map(navItem)}
          </nav>
          <div className="court-header-actions">
            <AppearanceMenu />
            {profile && (
              <Link to="/new-match" className="court-action court-header-create">
                <Plus aria-hidden="true" size={17} /> New match
              </Link>
            )}
            <NavLink to={accountPath} className="court-account" title={accountLabel} aria-label={accountLabel}>
              {accountIcon}
              {!profile && <span>Sign in</span>}
            </NavLink>
          </div>
        </div>
      </header>

      <div id="main-content" className="shell-content" tabIndex={-1}>
        <Suspense fallback={<RouteLoading />}>
          <Outlet />
        </Suspense>
      </div>

      <MobileNavigation style={navigationStyle} pathname={pathname} ownProfile={ownProfile} initials={profile ? getInitials(profile.name) : undefined} />
    </div>
  );
}
