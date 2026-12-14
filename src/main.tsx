import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "./store/useAuthStore";
import App from "./App.tsx";
import "./styles/index.css";

// 1. Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false, // Prevents refetching every time you click back to the tab
      retry: 1, // Only retry failed requests once
    },
  },
});

// In-flight private reads must not leak across sign-ins or tab changes.
useAuthStore.subscribe((current, previous) => {
  if (current.token !== previous.token) {
    queryClient.removeQueries({ predicate: ({ queryKey }) =>
      ["authAccount", "homepageMatches", "setup-player-search"].includes(String(queryKey[0])),
    });
  }
});
window.addEventListener("storage", (event) => {
  if (event.storageArea !== localStorage || (event.key !== null && event.key !== "instantwicket-auth")) return;
  if (localStorage.getItem("instantwicket-auth") === null) useAuthStore.getState().logout();
  else void useAuthStore.persist.rehydrate();
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/* 2. Provide the client to your App */}
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
