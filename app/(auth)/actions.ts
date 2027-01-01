"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  APP_URL,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  authService,
  getSessionToken,
  setSessionToken,
} from "@/lib/auth-service";
import { saveUser, type AuthUser } from "@/lib/users";

export type AuthFormState = {
  error?: string;
  notice?: string;
  name?: string;
  email?: string;
};

const UNAVAILABLE = "Something went wrong on our side. Please try again in a moment.";

/** Saves the user, then starts the session. No session is kept if saving fails. */
async function startSession(token: string, user: AuthUser) {
  try {
    await saveUser(user);
  } catch (error) {
    console.error("Failed to save user", error);
    await authService(token).signOut().catch(() => {});
    return false;
  }
  await setSessionToken(token);
  return true;
}

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function signInAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = field(formData, "email").trim();
  const password = field(formData, "password");
  if (!email || !password) return { email, error: "Enter your email and password." };

  const { data, error } = await authService().signIn.email({ email, password });
  if (error || !data?.token) return { email, error: error?.message || UNAVAILABLE };

  if (!(await startSession(data.token, data.user))) return { email, error: UNAVAILABLE };
  redirect("/workspaces");
}

export async function signUpAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const name = field(formData, "name").trim();
  const email = field(formData, "email").trim();
  const password = field(formData, "password");
  const values = { name, email };

  if (!name || !email) return { ...values, error: "Enter your name and email." };
  if (password.length < 8) return { ...values, error: "Password must be at least 8 characters." };

  const { data, error } = await authService().signUp.email({
    name,
    email,
    password,
    callbackURL: `${APP_URL}/sign-in`,
  });
  if (error || !data) return { ...values, error: error?.message || UNAVAILABLE };

  // No token means the service requires a verified email before sign-in.
  if (!data.token) {
    await saveUser(data.user).catch((e) => console.error("Failed to save user", e));
    return { notice: `Check ${email} for a verification link, then sign in.` };
  }

  if (!(await startSession(data.token, data.user))) {
    return { ...values, error: "Your account was created, but we couldn't finish signing you in. Try signing in." };
  }
  redirect("/workspaces");
}

export async function completeSocialSignIn(token: string): Promise<{ error: string }> {
  const cookieStore = await cookies();
  // Only accept a token if this browser started the social sign-in itself.
  if (!cookieStore.has(OAUTH_COOKIE)) {
    return { error: "This sign-in link expired. Please try again." };
  }
  cookieStore.delete(OAUTH_COOKIE);

  const { data } = await authService(token).getSession();
  if (!data?.user) return { error: "We couldn't verify your sign-in. Please try again." };

  if (!(await startSession(token, data.user))) return { error: UNAVAILABLE };
  redirect("/workspaces");
}

export async function signOutAction() {
  const token = await getSessionToken();
  if (token) await authService(token).signOut().catch(() => {});
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/sign-in");
}
