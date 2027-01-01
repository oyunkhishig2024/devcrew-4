import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { APP_URL, cookieOptions } from "@/lib/auth-service";
import { GITHUB_STATE_COOKIE, authorizeUrl, isGitHubConfigured } from "@/lib/github";
import { requireUser } from "@/lib/session";

export async function GET() {
  await requireUser();
  if (!isGitHubConfigured()) {
    return NextResponse.redirect(`${APP_URL}/workspaces/new?github=unconfigured`);
  }

  const state = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(authorizeUrl(state));
  response.cookies.set(GITHUB_STATE_COOKIE, state, { ...cookieOptions, maxAge: 600 });
  return response;
}
