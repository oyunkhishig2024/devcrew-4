import "server-only";

const API = "https://api.switchagents.ai/api/v1";

async function get<T>(key: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `ApiKey ${key}` },
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`SwitchAgent API ${res.status}`);
  return res.json();
}

/** Switch ROI interaction counts by agent id, or null if they can't be read. */
export async function roiActivity(key: string | null) {
  if (!key) return null;
  try {
    const me = await get<{ tenant_id: string; workspace_id: string }>(key, "/auth/api-key/identity");
    const page = await get<{ items?: { agent_id: string; interaction_count: number }[] }>(
      key,
      `/roi/agents/tenants/${me.tenant_id}/workspaces/${me.workspace_id}?page_size=200`,
    );
    return new Map((page.items ?? []).map((item) => [item.agent_id, item.interaction_count]));
  } catch (error) {
    console.error("Could not read Switch ROI", error);
    return null;
  }
}
