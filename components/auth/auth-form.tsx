"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertCircleIcon, MailCheckIcon } from "lucide-react";
import { signInAction, signUpAction, type AuthFormState } from "@/app/(auth)/actions";
import { PasswordInput } from "@/components/auth/password-input";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

const copy = {
  "sign-in": {
    title: "Welcome back",
    subtitle: "Sign in to your DevCrew account.",
    submit: "Sign in",
    pending: "Signing in…",
    switchText: "New to DevCrew?",
    switchLink: "Create an account",
    switchHref: "/sign-up",
  },
  "sign-up": {
    title: "Create your account",
    subtitle: "Start building with your crew in minutes.",
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Sign in",
    switchHref: "/sign-in",
  },
};

export function AuthForm({ mode }: { mode: keyof typeof copy }) {
  const isSignUp = mode === "sign-up";
  const text = copy[mode];
  const [state, action, pending] = useActionState<AuthFormState, FormData>(
    isSignUp ? signUpAction : signInAction,
    {},
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
        <p className="text-sm text-muted-foreground">{text.subtitle}</p>
      </div>

      <SocialButtons />

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or continue with email
        <span className="h-px flex-1 bg-border" />
      </div>

      {state.error && (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </div>
      )}
      {state.notice && (
        <div role="status" className="flex gap-2 rounded-lg border bg-muted p-3 text-sm">
          <MailCheckIcon className="mt-0.5 size-4 shrink-0" />
          {state.notice}
        </div>
      )}

      <form action={action} className="flex flex-col gap-4">
        {isSignUp && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" name="name" autoComplete="name" placeholder="Ada Lovelace" defaultValue={state.name} required className="h-10" />
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@company.com" defaultValue={state.email} required className="h-10" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            minLength={isSignUp ? 8 : undefined}
            aria-describedby={isSignUp ? "password-hint" : undefined}
            required
          />
          {isSignUp && (
            <p id="password-hint" className="text-xs text-muted-foreground">Use at least 8 characters.</p>
          )}
        </div>
        <Button type="submit" disabled={pending} className="mt-2 h-10">
          {pending && <Spinner />}
          {pending ? text.pending : text.submit}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {text.switchText}{" "}
        <Link href={text.switchHref} className="font-medium text-foreground underline-offset-4 hover:underline">
          {text.switchLink}
        </Link>
      </p>
    </div>
  );
}
