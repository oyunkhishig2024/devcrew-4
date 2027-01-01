"use client";

import { useState } from "react";
import { LockIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { GitHubRepo } from "@/lib/github";

type Props = { repos: GitHubRepo[]; value: string; onSelect: (id: string) => void };

export function RepoPicker({ repos, value, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const matches = repos.filter((repo) => repo.fullName.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = repos.find((repo) => repo.id === value);

  if (repos.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No repositories with write access were found. Create one on GitHub, then reload this page.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        // Enter in the search box must not submit the whole form.
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
        placeholder="Search repositories"
        aria-label="Search repositories"
        className="h-10"
      />
      <div role="radiogroup" aria-label="Repository" className="max-h-56 overflow-y-auto rounded-lg border p-1">
        {matches.map((repo) => (
          <label
            key={repo.id}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted has-checked:bg-brand-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="repoChoice"
              checked={value === repo.id}
              onChange={() => onSelect(repo.id)}
              className="accent-brand"
            />
            <span className="min-w-0 flex-1 truncate font-mono text-xs">{repo.fullName}</span>
            {repo.private && <LockIcon aria-label="Private" className="size-3.5 text-muted-foreground" />}
          </label>
        ))}
        {matches.length === 0 && <p className="p-2 text-sm text-muted-foreground">No matching repositories.</p>}
      </div>
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {selected ? `Linking ${selected.fullName} (${selected.defaultBranch})` : "Select one repository."}
      </p>
    </div>
  );
}
