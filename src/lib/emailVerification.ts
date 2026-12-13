import type { Challenge, Purpose } from "@/Api/EmailAuth";

export type AuthFlow =
  | { step: "request" }
  | { step: "code"; purpose: Purpose; challenge: Challenge; expiresAt: number; resendAt: number }
  | { step: "password"; grant: string; expiresAt: number }
  | { step: "done" };

export function issuedCode(challenge: Challenge, purpose: Purpose): AuthFlow {
  const now = Date.now();
  return { step: "code", purpose, challenge, expiresAt: now + challenge.expires_in * 1000,
    resendAt: now + challenge.resend_in * 1000 };
}
