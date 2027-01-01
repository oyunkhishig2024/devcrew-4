"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { OfficeAgent } from "@/lib/office/types";

const POLL_MS = 3000;

export type Connection = "live" | "reconnecting" | "signed-out";

const signature = (agents: OfficeAgent[]) => agents.map((a) => `${a.key}:${a.status}:${a.task?.issueId ?? ""}`).join();

/** Keeps agent statuses current while the tab is visible. */
export function useOfficeAgents(workspaceId: number, initial: OfficeAgent[]) {
  const [state, setState] = useState({ initial, agents: initial });
  const [connection, setConnection] = useState<Connection>("live");
  // A server re-render brings newer data than the last poll.
  if (state.initial !== initial) setState({ initial, agents: initial });

  const router = useRouter();
  const seen = useRef(signature(initial));
  useEffect(() => {
    seen.current = signature(initial);
  }, [initial]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;

    async function poll() {
      clearTimeout(timer);
      // Hidden tabs stop polling until they are shown again.
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch(`/api/workspaces/${workspaceId}/office`, { cache: "no-store", signal: controller.signal });
        if (response.status === 401) return setConnection("signed-out");
        if (!response.ok) throw new Error(`Status ${response.status}`);
        const { agents } = (await response.json()) as { agents: OfficeAgent[] };
        setState((current) => ({ ...current, agents }));
        setConnection("live");
        // The rest of the page shows the same statuses, so re-render it when one changes.
        if (signature(agents) !== seen.current) {
          seen.current = signature(agents);
          router.refresh();
        }
      } catch {
        if (controller.signal.aborted) return;
        setConnection("reconnecting");
      } finally {
        busy = false;
      }
      timer = setTimeout(poll, POLL_MS);
    }

    poll();
    document.addEventListener("visibilitychange", poll);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [workspaceId, router]);

  return { agents: state.agents, connection };
}
