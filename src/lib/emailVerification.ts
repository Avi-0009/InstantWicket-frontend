import type { Challenge, Enrollment, Purpose } from "@/Api/EmailAuth";

export type AuthFlow =
  | { step: "enrollment"; pending: Enrollment }
  | { step: "request" }
  | { step: "code"; purpose: Purpose; challenge: Challenge; pending?: Enrollment; expiresAt: number; resendAt: number }
  | { step: "password"; grant: string; expiresAt: number }
  | { step: "done" };

export function issuedCode(challenge: Challenge, purpose: Purpose, pending?: Enrollment): AuthFlow {
  const now = Date.now();
  return { step: "code", purpose, challenge, pending, expiresAt: now + challenge.expires_in * 1000,
    resendAt: now + challenge.resend_in * 1000 };
}
