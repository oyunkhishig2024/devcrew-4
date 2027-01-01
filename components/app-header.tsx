import { signOutAction } from "@/app/(auth)/actions";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export function AppHeader({ email }: { email: string }) {
  return (
    <header className="flex h-16 items-center justify-between gap-4 border-b bg-card px-4 sm:px-6">
      <Brand />
      <div className="flex items-center gap-3">
        <span className="hidden text-sm text-muted-foreground sm:block">{email}</span>
        <form action={signOutAction}>
          <Button type="submit" variant="outline">Sign out</Button>
        </form>
      </div>
    </header>
  );
}
