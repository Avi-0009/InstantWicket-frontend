import { isAxiosError } from "axios";
import { useQuery } from "@tanstack/react-query";
import { api } from "./Auth";

export type Purpose = "registration" | "enrollment" | "recovery";

export interface Challenge {
  challenge_id: string;
  challenge_token: string;
  expires_in: number;
  resend_in: number;
}

export interface AuthSession {
  token: string;
  user: { id: string; name: string; phone_no: string; email?: string; email_verified_at?: string; avatar?: string; profile_picture?: string };
}

export interface Enrollment {
  enrollment_token: string;
  expires_in: number;
}

const publicRequest = { headers: { Authorization: false } };

export const useEmailAuth = () => useQuery({
  queryKey: ["emailAuthAvailability"],
  staleTime: 30_000,
  queryFn: async () => {
    try {
      return (await api.get<{ email_auth: boolean }>("/auth/config", publicRequest)).data.email_auth;
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) return false;
      throw error;
    }
  },
});

export async function loginSecure(identifier: string, password: string) {
  return (await api.post<AuthSession | Enrollment>("/auth/login", { identifier, password }, publicRequest)).data;
}

export async function registerSecure(input: { name: string; phone_no: string; email: string; password: string }) {
  return (await api.post<Challenge>("/auth/register", input, publicRequest)).data;
}

export async function startEnrollment(enrollment_token: string, email: string) {
  return (await api.post<Challenge>("/auth/enrollment/start", { enrollment_token, email }, publicRequest)).data;
}

export async function startRecovery(email: string) {
  return (await api.post<Challenge>("/auth/recovery/request", { email }, publicRequest)).data;
}

function challengeBody({ challenge_id, challenge_token }: Challenge) {
  return { challenge_id, challenge_token };
}

export async function verifyCode(challenge: Challenge, purpose: Purpose, code: string) {
  return (await api.post<{ session?: AuthSession; reset_grant?: string; expires_in?: number }>(
    "/auth/challenges/verify", { ...challengeBody(challenge), purpose, code }, publicRequest,
  )).data;
}

export async function resendCode(challenge: Challenge) {
  return (await api.post<Challenge>("/auth/challenges/resend", challengeBody(challenge), publicRequest)).data;
}

export async function resetPassword(reset_grant: string, password: string) {
  await api.post("/auth/recovery/complete", { reset_grant, password }, publicRequest);
}

export function validateNewPassword(password: string, confirm: string) {
  if ([...password].length < 12 || new TextEncoder().encode(password).length > 72) {
    return "Use at least 12 characters and no more than 72 UTF-8 bytes.";
  }
  if (password !== confirm) return "The passwords do not match.";
  return "";
}
