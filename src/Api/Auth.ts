import axios from "axios";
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
  if (token) {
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
      const { isAuthenticated, logout } = useAuthStore.getState();
      if (isAuthenticated) {
        logout();
        // Full navigation, since interceptors live outside the router.
        if (window.location.pathname !== "/auth") {
          window.location.assign("/auth?expired=1");
        }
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

export const Logout = async () => {
  const response = await api.post("/auth/logout");
  return response.data;
};

export const ResetPassword = async (phone_no: string, password: string) => {
  const response = await api.put("/auth/reset-password", {
    phone_no,
    password,
  });
  return response.data;
};
