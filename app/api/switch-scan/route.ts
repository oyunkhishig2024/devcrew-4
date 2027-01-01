import { performScan } from "@/lib/switch-scan/service";

// Called by CloudHike Jobs, not by a signed-in browser: a per-scan token guards it.
export const maxDuration = 300;

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const body = await request.json().catch(() => null);
  const scanId = Number(body?.scanId);
  if (!token || !Number.isSafeInteger(scanId) || scanId <= 0 || scanId > 2147483647 || !(await performScan(scanId, token))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
