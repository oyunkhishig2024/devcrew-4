import { NextResponse, type NextRequest } from "next/server";
import { APP_URL } from "@/lib/auth-service";
import { GITHUB_STATE_COOKIE, connectGitHub } from "@/lib/github";
import { requireLocalUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  const user = await requireLocalUser();
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(GITHUB_STATE_COOKIE)?.value;

  let result = "failed";
  if (code && state && state === expected) {
    try {
      await connectGitHub(user.id, code);
      result = "connected";
    } catch (error) {
      console.error("Failed to connect GitHub", error);
    }
  }

  const response = NextResponse.redirect(`${APP_URL}/workspaces/new?github=${result}`);
  response.cookies.delete(GITHUB_STATE_COOKIE);
  return response;
}
