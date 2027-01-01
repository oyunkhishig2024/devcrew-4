import { NextResponse } from "next/server";
import { APP_URL, AUTH_URL, OAUTH_COOKIE, cookieOptions } from "@/lib/auth-service";

const PROVIDERS = ["google", "github"];

export async function GET(_: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!PROVIDERS.includes(provider) || !AUTH_URL) {
    return new NextResponse("Not found", { status: 404 });
  }

  const to = encodeURIComponent(`${APP_URL}/auth/callback`);
  const response = NextResponse.redirect(`${AUTH_URL}/social/${provider}?to=${to}`);
  response.cookies.set(OAUTH_COOKIE, "1", { ...cookieOptions, maxAge: 600 });
  return response;
}
