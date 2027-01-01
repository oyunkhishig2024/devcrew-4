import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/session";

export default async function WorkspacesLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="flex min-h-svh flex-col bg-muted/40">
      <AppHeader email={user.email} />
      <main className="flex flex-1 items-start justify-center p-4 sm:p-10">{children}</main>
    </div>
  );
}
