import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requireLocalUser } from "@/lib/session";
import { listWorkspaces } from "@/lib/workspaces";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireLocalUser();
  const rows = await listWorkspaces(user.id);
  if (rows.length === 0) redirect("/workspaces/new");

  // Pass on only what the client components render.
  const profile = { name: user.name, email: user.email, image: user.image };
  const workspaces = rows.map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    icon: workspace.icon,
    iconSrc: workspace.iconKey ? `/api/workspaces/${workspace.id}/icon` : undefined,
    repoFullName: workspace.repoFullName,
    repoUrl: workspace.repoUrl,
  }));
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar user={profile} workspaces={workspaces} />
        <SidebarInset className="min-w-0 bg-muted/40">
          <DashboardHeader user={profile} workspaces={workspaces} />
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-8 has-data-wide:max-w-none">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
