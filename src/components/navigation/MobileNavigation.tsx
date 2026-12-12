import { motion, useReducedMotion } from "framer-motion";
import { CirclePlus, CircleUserRound, House, Plus, Trophy, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { NavigationStyle } from "@/store/useNavigationPreference";

const destinations = [
  { name: "Home", to: "/", icon: House },
  { name: "Matches", to: "/matches", icon: Trophy },
  { name: "Create", to: "/new-match", icon: Plus },
  { name: "Players", to: "/players", icon: UsersRound },
  { name: "Profile", to: "/profile", icon: CircleUserRound },
] as const;

function activeItem(pathname: string, ownProfile: boolean) {
  if (pathname.startsWith("/match/") || pathname.startsWith("/matches/")) return 1;
  if (pathname.startsWith("/player_stats/")) return ownProfile ? 4 : 3;
  return destinations.findIndex(({ to }) => to === pathname);
}

function DockGlyph({ item, style, initials }: {
  item: (typeof destinations)[number];
  style: NavigationStyle;
  initials?: string;
}) {
  if (item.name === "Profile" && initials) {
    return <span className="mm-dock-avatar" aria-hidden="true">{initials}</span>;
  }
  const Icon = item.name === "Create" && style === "classic" ? CirclePlus : item.icon;
  return (
    <span className={item.name === "Create" ? "mm-dock-create-icon" : "mm-dock-icon"} aria-hidden="true">
      <Icon size={21} strokeWidth={1.8} />
    </span>
  );
}

export function MobileNavigation({ style, pathname, initials, ownProfile = false }: {
  style: NavigationStyle;
  pathname: string;
  ownProfile?: boolean;
  initials?: string;
}) {
  const index = activeItem(pathname, ownProfile);
  const reducedMotion = useReducedMotion();

  return (
    <nav className="mm-dock mm-dock--fixed" data-style={style} aria-label="Mobile navigation">
      <div className="mm-dock-track">
        {style === "capsule" && (
          <motion.span
            className="mm-dock-indicator-slot"
            aria-hidden="true"
            initial={false}
            animate={{ x: `${Math.max(0, index) * 100}%`, opacity: index < 0 || index === 2 ? 0 : 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.23, ease: [0.2, 0.72, 0.25, 1] }}
          >
            <span className="mm-dock-indicator" />
          </motion.span>
        )}
        {destinations.map((item, i) => (
          <Link
            key={item.name}
            to={item.to}
            className="mm-dock-item"
            data-create={item.name === "Create"}
            aria-label={item.name}
            aria-current={index === i ? (pathname === item.to ? "page" : "location") : undefined}
          >
            <DockGlyph item={item} style={style} initials={initials} />
            <span className="mm-dock-label" aria-hidden="true">{item.name}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function MobileNavPreview({ style }: { style: NavigationStyle }) {
  return (
    <span className="mm-dock mm-dock--preview" data-style={style} aria-hidden="true">
      <span className="mm-dock-track">
        {style === "capsule" && (
          <span className="mm-dock-indicator-slot"><span className="mm-dock-indicator" /></span>
        )}
        {destinations.map((item, i) => (
          <span className="mm-dock-item" key={item.name} data-create={item.name === "Create"} data-preview-active={i === 0}>
            <DockGlyph item={item} style={style} initials="IW" />
            <span className="mm-dock-label">{item.name}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
