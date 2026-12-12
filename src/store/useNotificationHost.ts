import { create } from "zustand";

interface NotificationHostState {
  host: HTMLDivElement | null;
  setHost: (host: HTMLDivElement | null) => void;
}

export const useNotificationHost = create<NotificationHostState>((set) => ({
  host: null,
  setHost: (host) => set({ host }),
}));
