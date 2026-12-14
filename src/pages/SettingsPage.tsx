import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Dialog } from "radix-ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEmailAuth } from "@/Api/EmailAuth";
import type { AuthSession } from "@/Api/EmailAuth";
import { ChevronRight, CircleUserRound, LogOut, Shield, X } from "lucide-react";
import { api, Logout } from "@/Api/Auth";
import { ProductHeading, ProductLink } from "@/components/common/ProductUI";
import { ThemePicker } from "@/components/common/ThemePicker";
import NavigationStylePicker from "@/components/navigation/NavigationStylePicker";
import { usePlayerStats } from "@/hooks/usePlayerQueries";
import { useAuthStore } from "@/store/useAuthStore";
import { notify } from "@/lib/notifications";

const batting = ["Right Handed", "Left Handed"];
const bowling = ["None", "Right Arm Fast", "Right Arm Medium", "Right Arm Offbreak", "Right Arm Legbreak", "Left Arm Fast", "Left Arm Medium", "Left Arm Orthodox", "Left Arm Chinaman"];

export default function SettingsPage() {
  const { user, setUser, logout } = useAuthStore();
  const client = useQueryClient();
  const profile = usePlayerStats(user?.id);
  const emailAuth = useEmailAuth();
  const ownAccount = useQuery({
    queryKey: ["authAccount", user?.id],
    enabled: !!user?.id && emailAuth.data === true,
    queryFn: async () => (await api.get<{ user: AuthSession["user"] }>("/auth/profile")).data.user,
  });
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const editing = params.has("edit");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const styles = profile.data;
  const phone = user?.phone_no || user?.phone || "";
  function setEditing(open: boolean) { setParams(open ? { edit: "1" } : {}, { replace: true }); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !user) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    if (!name) { notify.error("Enter your name."); return; }
    const payload = { name, phone_no: String(form.get("phone")), batting_style: String(form.get("batting")), bowling_style: String(form.get("bowling")) };
    setBusy(true);
    try {
      await notify.track(() => api.put("/auth/profile", payload), { id: "save-profile", loading: "Saving your details…", success: "Profile updated.", error: "Could not update your profile." });
      if (useAuthStore.getState().user?.id !== user.id) return;
      setUser({ ...user, ...payload });
      for (const key of ["authAccount", "playerStats", "allPlayerStats", "searchPlayerStats", "setup-player-search"]) {
        void client.invalidateQueries({ queryKey: [key] });
      }
      setEditing(false);
    } catch { /* the notification describes the error */ } finally { setBusy(false); }
  }
  async function signOut() {
    if (leaving) return;
    const signingOut = useAuthStore.getState().token;
    setLeaving(true);
    // Clear persisted access in this event, even if the page immediately reloads.
    navigate("/auth", { replace: true });
    logout();
    if (signingOut) {
      try { await Logout(signingOut); }
      catch { notify.error("Signed out locally. The server could not confirm sign-out."); }
    }
  }
  return <main className="product-page settings-product">
    <ProductHeading section="Clubhouse" title="Settings" description="Your account and how InstantWicket looks on this device." action={<ProductLink to="/profile">Cricket profile</ProductLink>}/>
    <div className="settings-columns">
      <div>
        <section className="product-section"><h2>Account</h2>
          <Dialog.Root open={editing} onOpenChange={(open) => { if (!busy) setEditing(open); }}>
            <Dialog.Trigger asChild><button className="settings-row"><CircleUserRound aria-hidden="true"/><span><strong>{user?.name}</strong><small>Edit account and playing styles</small></span><ChevronRight size={17}/></button></Dialog.Trigger>
            <Dialog.Portal><Dialog.Overlay className="product-overlay"/><Dialog.Content className="product-dialog">
              <Dialog.Title>Edit profile</Dialog.Title><Dialog.Description>These changes update your cricket profile. Your phone number stays in your account.</Dialog.Description>
              <Dialog.Close asChild><button type="button" className="product-dialog-close" aria-label="Close editor" disabled={busy}><X size={20}/></button></Dialog.Close>
              {!styles ? profile.isError ? <button className="product-button" onClick={() => void profile.refetch()}>Retry loading profile</button>
                : <p role="status">{profile.isPaused ? "Offline. Reconnect to edit your profile." : "Loading playing styles…"}</p>
                : <form key={styles.id} className="product-form" onSubmit={save}>
                <label>Name<input name="name" required maxLength={60} defaultValue={user?.name}/></label>
                <label>Phone number<input name="phone" type="tel" autoComplete="tel" pattern="[1-9][0-9]{9}" required defaultValue={phone}/></label>
                <label>Batting style<select name="batting" defaultValue={styles?.batting_style || user?.batting_style || ""}><option value="">Not set</option>{styles?.batting_style && !batting.includes(styles.batting_style) && <option>{styles.batting_style}</option>}{batting.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label>Bowling style<select name="bowling" defaultValue={styles?.bowling_style || user?.bowling_style || ""}><option value="">Not set</option>{styles?.bowling_style && !bowling.includes(styles.bowling_style) && <option>{styles.bowling_style}</option>}{bowling.map((s) => <option key={s}>{s}</option>)}</select></label>
                <button className="product-button product-button--primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
              </form>}
            </Dialog.Content></Dialog.Portal>
          </Dialog.Root>
          {emailAuth.data && <div className="settings-row"><Shield aria-hidden="true"/><span><strong>Verified email</strong><small className="break-all">{ownAccount.isError ? "Could not load verification status" : ownAccount.data?.email_verified_at ? ownAccount.data.email : ownAccount.isPending ? "Loading account…" : "Email verification required"}</small></span></div>}
          <div className="settings-row"><Shield aria-hidden="true"/><span><strong>Password recovery</strong><small>{emailAuth.data ? "Available through your verified email" : "Temporarily unavailable"}</small></span></div>
        </section>
        <section className="product-section"><h2>Support</h2><p>InstantWicket · Cricket scoring and match centre</p><Link className="product-link" to="/matches">Browse match centre</Link><button className="settings-row settings-signout" onClick={() => void signOut()} disabled={leaving}><LogOut aria-hidden="true"/><span>{leaving ? "Signing out…" : "Sign out"}</span></button></section>
      </div>
      <section className="product-section"><h2>Appearance</h2><p>Your colors and dock layout are saved separately on this device.</p><ThemePicker/><NavigationStylePicker/></section>
    </div>
  </main>;
}
