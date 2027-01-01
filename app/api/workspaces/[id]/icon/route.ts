import { getObject } from "@/lib/storage";
import { requireLocalUser } from "@/lib/session";
import { getWorkspace } from "@/lib/workspaces";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireLocalUser();
  const workspace = await getWorkspace(user.id, Number((await params).id));
  if (!workspace?.iconKey) return new Response("Not found", { status: 404 });

  const { bytes, contentType } = await getObject(workspace.iconKey);
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": contentType ?? "application/octet-stream",
      // Uploaded SVGs can carry scripts. Never let them run on our origin.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=3600",
    },
  });
}
