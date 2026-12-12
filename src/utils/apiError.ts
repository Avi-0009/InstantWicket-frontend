import { AxiosError } from "axios";

/** The error envelope every failing endpoint returns: { "error": "..." }. */
interface ApiErrorBody {
  error?: string;
}

/**
 * Pulls a human-readable message out of whatever a failed request threw.
 *
 * Replaces the `catch (err: any) { err.response?.data?.error }` pattern that
 * was repeated in a dozen components — `any` silently disabled type checking
 * on everything downstream of the catch.
 */
export const getApiError = (error: unknown, fallback: string): string => {
  if (error instanceof AxiosError) {
    const body = error.response?.data as ApiErrorBody | undefined;
    if (body?.error) return body.error;
    if (error.message) return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};

/** True when the request failed because the session is no longer valid. */
export const isAuthError = (error: unknown): boolean =>
  error instanceof AxiosError && error.response?.status === 401;
