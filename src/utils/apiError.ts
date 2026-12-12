import { isAxiosError } from "axios";

const conflictMessages: Record<string, string> = {
  "innings is no longer ongoing": "This innings has ended.",
  "innings closed: all batters are out": "All batters are out. Review the innings before continuing.",
  "no balls found to undo": "There are no deliveries to undo.",
};

export function getApiError(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;

  const response = error.response;
  if (!response) return "Connection interrupted. Check the latest state before making another change.";
  if (response.status === 401) return "Sign in again to continue.";
  if (response.status === 403) return "You do not have permission for this action.";
  if (response.status === 429) return "Too many requests. Wait a moment and try again.";

  const body: unknown = response.data;
  if (
    (response.status === 404 || response.status === 409) &&
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string" &&
    Object.hasOwn(conflictMessages, body.error)
  ) {
    return conflictMessages[body.error];
  }
  return fallback;
}

export const isAuthError = (error: unknown): boolean =>
  isAxiosError(error) && error.response?.status === 401;
