import { getAuthToken } from "./auth-token";
import { ApiError, sendRequest, type ApiFetchOptions } from "./request";

export { ApiError, API_BASE_URL, type ApiFetchOptions, type ApiFetcher, type ApiFieldError } from "./request";

const SIGN_IN_URL = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ?? "/auth/sign-in";

/**
 * Calls the backend from the browser, attaching the Clerk session token as a bearer token.
 * A 401 (no or expired session) sends the browser to the sign-in page, which returns here afterwards.
 */
export async function apiFetch<T = unknown>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const token = options.auth === false ? null : await getAuthToken();
  try {
    return await sendRequest<T>(path, options, token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && typeof window !== "undefined") {
      // A full page load on purpose: it lets Clerk refresh or end the session.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`${SIGN_IN_URL}?redirect_url=${encodeURIComponent(window.location.href)}`);
    }
    throw error;
  }
}
