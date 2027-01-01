import { CircleCheckIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  configured: boolean;
  account: { login: string } | null;
  /** True when GitHub rejected the stored token. */
  expired: boolean;
  disconnect: () => Promise<void>;
};

export function GitHubConnectionPanel({ configured, account, expired, disconnect }: Props) {
  if (!configured) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        GitHub isn&apos;t set up yet. Add <code className="font-mono text-xs">GITHUB_CLIENT_ID</code>,{" "}
        <code className="font-mono text-xs">GITHUB_CLIENT_SECRET</code> and{" "}
        <code className="font-mono text-xs">TOKEN_ENCRYPTION_KEY</code> to .env, then restart the server.
      </p>
    );
  }

  if (!account) {
    return (
      // A plain link: this leaves the app, and must not be prefetched.
      <a
        href="/api/github/connect"
        data-github-connect
        className={cn(buttonVariants({ variant: "outline" }), "h-10")}
      >
        Connect GitHub account
      </a>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
      <span className="flex min-w-0 items-center gap-2">
        {!expired && <CircleCheckIcon className="size-4 shrink-0 text-success" />}
        <span className="truncate">
          {expired ? "Access expired for " : "Connected as "}
          <span className="font-medium">{account.login}</span>
        </span>
      </span>
      <span className="flex shrink-0 gap-2">
        {expired && (
          <a href="/api/github/connect" data-github-connect className={cn(buttonVariants({ size: "sm" }))}>
            Reconnect
          </a>
        )}
        {/* formAction lets this button sit inside the workspace form. */}
        <Button type="submit" formAction={disconnect} formNoValidate variant="ghost" size="sm" data-disconnect>
          Disconnect
        </Button>
      </span>
    </div>
  );
}
