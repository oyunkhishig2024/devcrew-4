"use client";

import { useState, useTransition } from "react";
import { removeAnthropicKeyAction, saveAnthropicKeyAction, type KeyActionState } from "@/app/dashboard/settings/actions";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

export function AnthropicKeyForm({ workspaceId, lastFour }: { workspaceId: number; lastFour: string | null }) {
  const [key, setKey] = useState("");
  const [state, setState] = useState<KeyActionState>({});
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<KeyActionState>) {
    setState({});
    startTransition(async () => {
      try {
        const result = await action();
        setState(result);
        if (!result.error) setKey("");
      } catch {
        setState({ error: "Something went wrong. Please try again." });
      }
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveAnthropicKeyAction(workspaceId, key));
      }}
      className="flex max-w-lg flex-col gap-3"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="anthropic-key">Anthropic API key</Label>
        <PasswordInput id="anthropic-key" autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} placeholder={lastFour ? `Saved, ends in ${lastFour}` : "sk-ant-..."} className="h-10" />
        <p className="text-xs text-muted-foreground">
          Stored encrypted. Your agents run on Claude with this key, using your credit. If SwitchAgent is connected, saving it also scans them.
        </p>
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-success">{state.message}</p>}
      <div className="flex gap-2">
        <Button type="submit" className="h-10" disabled={pending || !key.trim()}>
          {pending && <Spinner />}
          Save key
        </Button>
        {lastFour && (
          <Button type="button" variant="outline" className="h-10" disabled={pending} onClick={() => run(removeAnthropicKeyAction)}>
            Remove key
          </Button>
        )}
      </div>
    </form>
  );
}
