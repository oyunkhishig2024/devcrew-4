import "server-only";

// CloudHike Jobs Service: it calls our URL in the background.
function config() {
  const url = process.env.JOBS_API_URL?.replace(/\/$/, "");
  const key = process.env.JOBS_API_KEY;
  if (!url || !key) throw new Error("JOBS_API_URL and JOBS_API_KEY must be set.");
  return { url, key };
}

export async function submitJob(target: string, token: string, body: unknown) {
  const { url, key } = config();
  const res = await fetch(`${url}/runs`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({
      url: target,
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body,
      timeoutSeconds: 300,
      // A retry would charge the user's Anthropic account again.
      retries: 0,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`CloudHike Jobs rejected the run (${res.status}): ${await res.text()}`);
  const { id } = (await res.json()) as { id: string };
  return String(id);
}

export async function jobStatus(id: string) {
  const { url, key } = config();
  const res = await fetch(`${url}/runs/${encodeURIComponent(id)}`, {
    headers: { "x-api-key": key },
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) return null;
  return ((await res.json()) as { status?: string }).status ?? null;
}
