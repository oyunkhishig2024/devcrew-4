"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCwIcon } from "lucide-react";
import { syncIssuesAction, type SyncResult } from "@/app/dashboard/board/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const POLL_MS = 30_000;

/** Loads GitHub issues on open, every 30 seconds while visible, and on demand. */
export function SyncControls({ workspaceId }: { workspaceId: number }) {
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<SyncResult & { at: string }>();
  const busy = useRef(false);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    let next: SyncResult;
    try {
      next = await syncIssuesAction(workspaceId);
    } catch {
      next = { added: 0, error: "We couldn't load issues from GitHub. Please try again." };
    }
    setResult({ ...next, at: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) });
    setSyncing(false);
    busy.current = false;
  }, [workspaceId]);

  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    syncIfVisible();
    const timer = setInterval(syncIfVisible, POLL_MS);
    document.addEventListener("visibilitychange", syncIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", syncIfVisible);
    };
  }, [sync]);

  return (
    <>
      <p role="status" className={cn("text-xs text-muted-foreground", result?.error && "text-destructive")}>
        {result?.error ?? (result && `${result.added ? `${result.added} new · ` : ""}Synced ${result.at}`)}
        {result?.reconnect && (
          <>
            {" "}
            <a href="/api/github/connect" className="font-medium underline">
              Connect GitHub
            </a>
          </>
        )}
      </p>
      <Button variant="outline" className="h-10 px-4" onClick={() => void sync()} disabled={syncing}>
        <RefreshCwIcon className={cn(syncing && "animate-spin")} />
        Refresh
      </Button>
    </>
  );
}
