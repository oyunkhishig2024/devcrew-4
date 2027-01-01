<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# DevCrew project guide

DevCrew gives AI agents workspaces to work in. Each workspace has exactly one GitHub repository.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui (`base-nova`, built on Base UI), Drizzle ORM with Postgres, a hosted Better Auth service, S3-compatible storage and Inngest.

## Folder structure

```
app/                  Routes. Pages, layouts, route handlers, server actions
  (auth)/             Sign-in and sign-up, plus their actions
  auth/               Social sign-in redirect and callback
  api/                Route handlers (github, inngest, workspaces)
  workspaces/         Workspace chooser, /new form, actions.ts
  dashboard/          Sidebar layout and its section pages (overview, board, ...)
  globals.css         All design tokens
components/
  ui/                 shadcn primitives (add with `npx shadcn add`)
  <feature>/          Feature components, e.g. auth/, workspace/
  *.tsx               Shared app components (brand, app-header)
db/                   schema.ts and the Drizzle client
hooks/                Client hooks
lib/                  Server logic and shared utilities
```

## User flow

1. Sign in or sign up lands on `/workspaces`.
2. With no workspace, `/workspaces` and `/dashboard` redirect to `/workspaces/new`.
3. **Next** on either workspace page goes to `/dashboard?workspace=<id>`.

## Design guidelines

### Color

- `app/globals.css` is the only place colors are defined. Change `:root` and `.dark` to re-theme.
- Use semantic classes: `bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border`, `bg-primary`, `text-brand`, `bg-brand-muted`, `bg-panel`, `text-success`, `text-destructive`.
- For colorful icons, cards and banners use the `tone-*` classes (violet, sky, emerald, amber, rose) with `--tone` and `--tone-end`.
- Never write hex, rgb or oklch values, or palette classes such as `bg-indigo-500`, in components. Third-party logos are the exception.
- Need a new color? Add a token in `:root` and `.dark`, then map it in `@theme inline`.

### Typography

Geist (`font-sans`) for UI, Geist Mono (`font-mono`) for repository names, branches and code. Fonts load in `app/layout.tsx`.

| Role            | Classes                                  |
| --------------- | ---------------------------------------- |
| Page title      | `text-2xl font-semibold tracking-tight`  |
| Section heading | `text-sm font-medium`                    |
| Body            | `text-sm`                                |
| Supporting text | `text-sm text-muted-foreground`          |
| Caption         | `text-xs text-muted-foreground`          |
| Marketing hero  | `text-4xl font-semibold tracking-tight`  |

Use only weights 400, 500 and 600. Write headings and buttons in sentence case.

### Layout and components

- Reuse `components/ui` before building something new. Use `lucide-react` for icons.
- Form cards: `rounded-xl border bg-card p-6 sm:p-8`, `max-w-lg`, on `bg-muted/40`.
- Primary controls and inputs in forms are `h-10`. One primary button per screen.
- Spacing uses the Tailwind scale: `gap-2` within a field, `gap-6` or `gap-8` between sections.
- Design mobile first. Every control needs a label, keyboard access and a visible focus state.
- Errors use `role="alert"` with the destructive style. Pending buttons show `<Spinner />`.

## Coding conventions

- Server Components by default. Add `"use client"` only for state, effects or browser APIs.
- Import with the `@/` alias. File names are kebab-case, components PascalCase, named exports except for Next.js special files.
- Mutations are server actions. Each one authenticates, validates every input and returns `{ error }` for expected failures.
- Protect pages and handlers with `requireUser()`, or `requireLocalUser()` when you need the database `users.id`.
- Scope every workspace query to its owner (`lib/workspaces.ts`).
- Modules that read secrets start with `import "server-only"`. Encrypt stored third-party tokens with `lib/crypto.ts` and never send them to the browser.
- Schema changes go in `db/schema.ts`. Review the SQL before applying it to a shared database.
- Keep `.env.example` in step with every new environment variable.
- Before finishing, run `npx tsc --noEmit` and `npm run build`.

## Agent pipeline

Analyst → Developer → Reviewer → Tester → pull request. Each stage is one Claude Managed Agents session recorded in `agent_runs`. Inngest (`lib/inngest/pipeline.ts`) polls it; `lib/pipeline/` holds the protocol, the transitions and the engine; `lib/pull-requests.ts` opens and merges. The app, not an agent, opens and merges pull requests. Max turns is enforced by counting model requests and interrupting the session.

## Working on a workspace repository

- A workspace's repository is `workspaces.repo_full_name`. Agents work only in that repository.
- Get access through the owner's connection (`lib/github.ts`); never log or copy the token.
- Work on a branch from `repo_default_branch` and open a pull request. Do not push to the default branch.
