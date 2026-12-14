import axios from "axios";
import { notify } from "../lib/notifications";
import { useAuthStore } from "../store/useAuthStore";

const baseURL = import.meta.env.VITE_Api;

if (!baseURL) {
  // Fail loudly in the console rather than firing every request at the
  // current origin and getting confusing 404s.
  console.error(
    "VITE_Api is not set. Copy .env.example to .env and point it at the API.",
  );
}

export const api = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  // Read from the store rather than a captured value so a token refreshed in
  // another tab is picked up on the next request.
  const token = useAuthStore.getState().token;
  if (token && config.headers.Authorization !== false) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 means the session was revoked or expired server-side. Without
    // this the stale token sat in localStorage and every subsequent request
    // failed silently until the user cleared storage by hand.
    if (error?.response?.status === 401) {
      const { isAuthenticated, logout, token } = useAuthStore.getState();
      // Only the credential that actually failed may end a session.
      if (isAuthenticated && token && error.config?.headers?.Authorization === `Bearer ${token}`) {
        logout();
        notify.warning("Your session expired. Please sign in again.");
      }
    }
    return Promise.reject(error);
  },
);

export const Login = async (phone_no: string, password: string) => {
  const response = await api.post("/auth/login", { phone_no, password });
  return response.data;
};

export const Register = async (
  name: string,
  phone_no: string,
  password: string,
) => {
  const response = await api.post("/auth/register", {
    name,
    phone_no,
    password,
  });
  return response.data;
};

// Capture only the outgoing session. Let revocation finish across a page unload.
export const Logout = async (token: string) => {
  if (!baseURL) throw new Error("Missing API URL");
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(baseURL.replace(/\/$/, "") + "/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      keepalive: true,
    });
    if (!response.ok && response.status !== 401) throw new Error("Logout failed");
  } finally {
    clearTimeout(deadline);
  }
};
