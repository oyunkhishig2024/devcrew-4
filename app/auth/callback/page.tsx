"use client";

import { cn } from "cn";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { completeSocialSignIn } from "@/app/(auth)/actions";
import { buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export default function AuthCallbackPage() {
  const [error, setError] = useState<string>();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    // The token arrives in the URL fragment. Read it, then remove it from history.
    const params = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, "", window.location.pathname);
    const token = params.get("token");

    if (!token) {
      setError("Sign-in was not completed.");
      return;
    }
    completeSocialSignIn(token).then((result) => {
      if (result?.error) setError(result.error);
    });
  }, []);

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      {error ? (
        <>
          <p role="alert" className="text-sm text-destructive">{error}</p>
          <Link href="/sign-in" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            Back to sign in
          </Link>
        </>
      ) : (
        <>
          <Spinner className="size-6" />
          <p className="text-sm text-muted-foreground">Signing you in…</p>
        </>
      )}
    </main>
  );
}
