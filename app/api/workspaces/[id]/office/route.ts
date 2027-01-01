import { getOfficeAgents } from "@/lib/office/status";
import { getCurrentUser, requireLocalUser } from "@/lib/session";
import { getWorkspace } from "@/lib/workspaces";

/** What the live office polls. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  // A fetch can't follow the sign-in redirect usefully, so say so with a status.
  if (!(await getCurrentUser())) return Response.json({ error: "Signed out" }, { status: 401 });
  const user = await requireLocalUser();
  const id = Number((await params).id);
  const workspace = Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? await getWorkspace(user.id, id) : undefined;
  if (!workspace) return Response.json({ error: "Not found" }, { status: 404 });

  return Response.json({ agents: await getOfficeAgents(workspace.id) }, { headers: { "cache-control": "no-store" } });
}
