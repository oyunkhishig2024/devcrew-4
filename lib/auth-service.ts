import "server-only";
import { createAuthClient } from "better-auth/client";
import { cookies } from "next/headers";

export const AUTH_URL = (process.env.AUTH_URL ?? "").replace(/\/$/, "");
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const SESSION_COOKIE = "devcrew_session";
export const OAUTH_COOKIE = "devcrew_oauth_pending";

const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

/** Better Auth client for the hosted auth service. Server only. */
export function authService(token?: string) {
  const publishableKey = process.env.AUTH_PUBLISHABLE_KEY;
  if (!AUTH_URL || !publishableKey) {
    throw new Error("AUTH_URL and AUTH_PUBLISHABLE_KEY must be set in .env");
  }

  return createAuthClient({
    baseURL: AUTH_URL,
    fetchOptions: {
      cache: "no-store",
      headers: {
        "x-api-key": publishableKey,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    },
  });
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

export async function setSessionToken(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_MAX_AGE });
}

export async function getSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}
