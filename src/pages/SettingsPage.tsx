import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/useAuthStore";
import { useNotificationHost } from "@/store/useNotificationHost";
import { Dialog } from "radix-ui";
import { ThemePicker } from "@/components/common/ThemePicker";
import NavigationStylePicker from "@/components/navigation/NavigationStylePicker";
import { Button } from "@/components/ui/button";
import { Logout, api } from "../Api/Auth";
import { usePlayerStats } from "../hooks/usePlayerQueries";
import CustomDropdown from "../components/scoring/CustomDropdown";
import {
  LogOut,
  ChevronLeft,
  UserCircle,
  ShieldCheck,
  Phone,
  Loader2,
  Edit2,
  X,
} from "lucide-react";
import { notify } from "@/lib/notifications";

const SettingsSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <div className="mb-6 animate-fade-in">
    <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 px-2">
      {title}
    </h3>
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm transition-colors">
      {children}
    </div>
  </div>
);

const SettingsPage = () => {
  const { user, logout, setUser } = useAuthStore();
  const navigate = useNavigate();
  const setNotificationHost = useNotificationHost((state) => state.setHost);

  // Fetch stats seamlessly using your custom TanStack hook
  const { data: playerStats, isLoading, refetch } = usePlayerStats(user?.id);

  // --- EDIT PROFILE STATE ---
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    batting_style: "Right Handed",
    bowling_style: "Right Arm Medium",
  });

  // Dropdown options for playing styles
  const battingOptions = [
    // These must match the values the API stores, or the dropdown renders its
    // placeholder for every account and silently rewrites the style on save.
    { id: "Right Handed", name: "Right Handed" },
    { id: "Left Handed", name: "Left Handed" },
  ];

  const bowlingOptions = [
    { id: "None", name: "None" },
    { id: "Right Arm Fast", name: "Right Arm Fast" },
    { id: "Right Arm Medium", name: "Right Arm Medium" },
    { id: "Right Arm Offbreak", name: "Right Arm Offbreak" },
    { id: "Right Arm Legbreak", name: "Right Arm Legbreak" },
    { id: "Left Arm Fast", name: "Left Arm Fast" },
    { id: "Left Arm Medium", name: "Left Arm Medium" },
    { id: "Left Arm Orthodox", name: "Left Arm Orthodox" },
    { id: "Left Arm Chinaman", name: "Left Arm Chinaman" },
  ];

  /**
   * Seeds the form from the latest profile data and opens the modal.
   *
   * This used to run in an effect keyed on [playerStats, user], which meant a
   * background refetch could overwrite whatever the user was typing.
   */
  const openEditModal = () => {
    setFormData({
      name: playerStats?.name || user?.name || "",
      phone: playerStats?.phone_no || user?.phone_no || user?.phone || "",
      batting_style: playerStats?.batting_style || "Right Handed",
      bowling_style: playerStats?.bowling_style || "Right Arm Medium",
    });
    setIsEditModalOpen(true);
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await notify.track(Logout, {
        id: "logout", loading: "Signing out?", success: "You are signed out.",
        error: "Could not end the session on the server.",
      });
    } catch {
      // Clear the browser session even if the server could not be reached.
    } finally {
      logout();
      navigate("/auth");
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      // The API field is phone_no. Sending `phone` meant the backend saw an
      // empty phone_no and its COALESCE(NULLIF(...)) quietly kept the old
      // value, so phone edits appeared to save but never did.
      await notify.track(() => api.put("/auth/profile", {
        name: formData.name,
        phone_no: formData.phone,
        batting_style: formData.batting_style,
        bowling_style: formData.bowling_style,
      }), {
        id: "save-profile", loading: "Saving profile?", success: "Profile updated.",
        error: "Could not update the profile.",
      });

      if (user) {
        setUser({
          ...user,
          name: formData.name,
          phone_no: formData.phone,
          batting_style: formData.batting_style,
          bowling_style: formData.bowling_style,
        });
      }

      await refetch();
      setIsEditModalOpen(false);
    } catch {
      // The notification is already updated. Leave the form open.
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <Dialog.Root open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
      <main className="p-4 md:p-6 max-w-2xl mx-auto w-full animate-fade-in pb-24 bg-background min-h-screen transition-colors duration-200 relative">
        {/* HEADER */}
        <div className="flex items-center gap-3 mb-8">
          <button
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="p-2 bg-card border border-border rounded-full hover:bg-card-hover hover:border-primary/50 transition-all shadow-sm text-foreground"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[28px] font-bold text-foreground">Settings</h1>
        </div>

        {/* OFFICIAL PLAYER CARD */}
        <div className="bg-linear-to-br from-card to-background p-8 rounded-3xl border border-border shadow-lg text-center mb-8 relative overflow-hidden">
          {/* Background Ambient Glow */}

          <div className="relative z-10">
            {/* Edit Button */}
            <Dialog.Trigger asChild>
            <button
              onClick={openEditModal}
              className="absolute top-0 right-0 p-2.5 bg-primary/10 text-primary rounded-full hover:bg-primary/20 transition-colors shadow-sm"
              title="Edit Profile"
            >
              <Edit2 className="w-5 h-5" />
            </button>
            </Dialog.Trigger>

            <div className="w-24 h-24 bg-primary/10 border-2 border-primary/20 rounded-full mx-auto flex items-center justify-center mb-4 shadow-inner">
              <UserCircle className="w-16 h-16 text-primary" />
            </div>

            <h2 className="text-2xl font-black text-foreground flex items-center justify-center gap-2">
              {playerStats?.name || user?.name}
              {isLoading && (
                <Loader2 className="w-4 h-4 text-primary animate-spin" />
              )}
            </h2>

            <div className="flex items-center justify-center gap-2 mt-1 mb-6">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <p className="text-sm font-semibold text-primary">
                Verified Player
              </p>
            </div>

            {/* Details Summary */}
            <div className="border-t border-border/50 pt-6 mt-2">
              {/* Phone Number */}
              <div className="flex items-center justify-center gap-2 text-muted-foreground mb-6">
                <Phone className="w-4 h-4" />
                <span className="font-medium text-sm tracking-wide">
                  {playerStats?.phone_no ||
                    user?.phone_no ||
                    user?.phone ||
                    "No phone linked"}
                </span>
              </div>

              {/* Playing Styles */}
              <div className="flex justify-center gap-4 mb-6">
                <div className="flex-1 max-w-35">
                  <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">
                    Batting Style
                  </div>
                  <div className="text-sm font-black text-foreground capitalize truncate">
                    {isLoading ? "..." : playerStats?.batting_style || "N/A"}
                  </div>
                </div>

                <div className="w-px bg-border/60"></div>

                <div className="flex-1 max-w-35">
                  <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">
                    Bowling Style
                  </div>
                  <div className="text-sm font-black text-foreground capitalize truncate">
                    {isLoading ? "..." : playerStats?.bowling_style || "N/A"}
                  </div>
                </div>
              </div>

              {/* 🔥 NEW: Career Stats Grid */}
              <div className="bg-background/50 rounded-2xl p-4 border border-border/50 shadow-inner mt-4">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div>
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">
                      Matches
                    </div>
                    <div className="text-sm font-black text-foreground">
                      {playerStats?.career_matches || 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">
                      Runs
                    </div>
                    <div className="text-sm font-black text-foreground">
                      {playerStats?.career_runs || 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">
                      SR
                    </div>
                    <div className="text-sm font-black text-primary">
                      {playerStats?.strike_rate?.toFixed(1) || "0.0"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">
                      ECO
                    </div>
                    <div className="text-sm font-black text-destructive">
                      {playerStats?.economy?.toFixed(1) || "0.0"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <SettingsSection title="Appearance">
          <div className="p-3 sm:p-4">
            <h4 className="mb-2 text-sm font-semibold">Color theme</h4>
            <ThemePicker />
            <NavigationStylePicker />
          </div>
        </SettingsSection>

        {/* LOGOUT */}
        <div className="mt-8">
          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full bg-border/30 hover:bg-destructive/10 border border-border hover:border-destructive/50 text-destructive rounded-xl p-4 flex items-center justify-center gap-2 font-bold transition-all shadow-sm"
          >
            <LogOut className="w-5 h-5" />
            Log Out
          </button>
        </div>

        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog-panel foundation-card">
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close edit profile" className="absolute top-3 right-3">
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
            <Dialog.Title className="mb-1 pr-12 font-display text-2xl font-bold">Edit profile</Dialog.Title>
            <Dialog.Description className="mb-5 text-sm text-muted-foreground">Update your name and playing styles.</Dialog.Description>
            <div ref={setNotificationHost} />
            <form onSubmit={handleUpdateProfile} className="space-y-4">
                <div>
                  <label htmlFor="profile-name" className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1 block">
                    Full name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    className="field-control"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1 block">
                    Batting Style
                  </label>
                  <CustomDropdown
                    placeholder="Select Batting Style"
                    value={formData.batting_style}
                    options={battingOptions}
                    onChange={(val) =>
                      setFormData({ ...formData, batting_style: val })
                    }
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1 block">
                    Bowling Style
                  </label>
                  <CustomDropdown
                    placeholder="Select Bowling Style"
                    value={formData.bowling_style}
                    options={bowlingOptions}
                    onChange={(val) =>
                      setFormData({ ...formData, bowling_style: val })
                    }
                    direction="up"
                  />
                </div>

                <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
                  {isSubmitting ? "Saving?" : "Save changes"}
                </Button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </main>
    </Dialog.Root>
  );
};

export default SettingsPage;
