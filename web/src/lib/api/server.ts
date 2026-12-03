import "server-only";
import { auth } from "@clerk/nextjs/server";
import { ApiError, sendRequest, type ApiFetchOptions } from "./request";

export { ApiError, API_BASE_URL, type ApiFetchOptions, type ApiFetcher, type ApiFieldError } from "./request";

/**
 * Calls the backend from Server Components, Route Handlers and Server Actions with the
 * server-side Clerk session token. Same contract as `apiFetch`, except that a 401 (no or
 * expired session) redirects to the sign-in page, which returns to the current page afterwards.
 */
export async function serverApiFetch<T = unknown>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const session = await auth();
  const token = options.auth === false ? null : await session.getToken();
  try {
    return await sendRequest<T>(path, options, token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return session.redirectToSignIn();
    throw error;
  }
}
