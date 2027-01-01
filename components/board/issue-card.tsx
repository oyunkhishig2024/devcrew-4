import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BotIcon, CalendarIcon, CheckIcon, GitPullRequestIcon, MoreHorizontalIcon, PlayIcon, PlusIcon, SquareIcon, Trash2Icon } from "lucide-react";
import { TYPE_ICONS } from "@/components/board/type-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { AGENT_DEFAULTS } from "@/lib/agents";
import { PRIORITY_META, TYPE_META, type BoardIssue } from "@/lib/issues";
import { cn } from "@/lib/utils";

// UTC on both sides, so the server and browser print the same day.
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function IssueCard({
  issue,
  busy,
  onOpen,
  onAddNew,
  onDelete,
  onRun,
  onStop,
}: {
  issue: BoardIssue;
  busy: boolean;
  onOpen: (issue: BoardIssue) => void;
  onAddNew: (issue: BoardIssue) => void;
  onDelete: (issue: BoardIssue) => void;
  onRun: (issue: BoardIssue) => void;
  onStop: (issue: BoardIssue) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id });
  // Finished cards, and ones an agent is working on, can't be run again.
  const running = isRunning(issue);
  const runnable = !busy && !running && issue.status !== "done";
  const pr = running ? null : issue.pr;
  const openPr = () => pr && window.open(pr.url, "_blank", "noopener,noreferrer");
  const name = issue.githubNumber ? `#${issue.githubNumber}` : `DC-${issue.id}`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "opacity-40")}
    >
      <div
        {...attributes}
        {...listeners}
        onClick={() => onOpen(issue)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !isDragging) {
            event.preventDefault();
            onOpen(issue);
          } else {
            listeners?.onKeyDown?.(event);
          }
        }}
        className="cursor-grab touch-manipulation rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <IssueCardBody issue={issue} />
      </div>

      {/* Beside the draggable area, not inside it, so these never start a drag or open the card. */}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${name}`}
          render={<Button variant="ghost" size="icon-sm" className="absolute top-2 right-2" />}
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36">
          <DropdownMenuItem onClick={() => onAddNew(issue)}>
            <PlusIcon />
            Add new
          </DropdownMenuItem>
          {pr ? (
            <DropdownMenuItem onClick={openPr}>
              <CheckIcon className="text-success" />
              View PR #{pr.number}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={!runnable} onClick={() => onRun(issue)}>
              <PlayIcon />
              Run
            </DropdownMenuItem>
          )}
          {running && (
            <DropdownMenuItem disabled={busy} onClick={() => onStop(issue)}>
              <SquareIcon />
              Stop agent
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={busy} onClick={() => onDelete(issue)}>
            <Trash2Icon />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {pr && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute right-2 bottom-1.5 rounded-full bg-success/20 text-success hover:bg-success/30 hover:text-success"
          aria-label={`Pull request #${pr.number} created for ${name}. Open it on GitHub.`}
          title={`PR #${pr.number} created`}
          onClick={openPr}
        >
          <CheckIcon />
        </Button>
      )}

      {issue.status !== "done" && !pr && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute right-2 bottom-1.5 rounded-full bg-success/12 text-success hover:bg-success/25 hover:text-success"
          aria-label={running ? `Stop the agent working on ${name}` : `Run ${name} with the agents`}
          title={running ? "Stop agent" : "Run with the agents"}
          disabled={busy || (!running && !runnable)}
          onClick={() => (running ? onStop(issue) : onRun(issue))}
        >
          {busy ? <Spinner /> : running ? <SquareIcon className="fill-current" /> : <PlayIcon className="fill-current" />}
        </Button>
      )}
    </li>
  );
}

const isRunning = (issue: BoardIssue) => issue.run?.status === "queued" || issue.run?.status === "running";

export function IssueCardBody({ issue, className }: { issue: BoardIssue; className?: string }) {
  const type = TYPE_META[issue.type];
  const priority = PRIORITY_META[issue.priority];
  const Icon = TYPE_ICONS[issue.type];

  return (
    <article
      className={cn(
        "flex flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground shadow-xs transition-shadow hover:shadow-md",
        issue.pr && !isRunning(issue) && !issue.pr.failed && "border-success bg-linear-to-b from-success/15 to-success/15",
        issue.pr?.failed && !isRunning(issue) && "border-destructive/50",
        className,
      )}
    >
      <div className="flex items-center gap-2 pr-8">
        <span className={cn("inline-flex items-center gap-1 rounded-md bg-(--tone)/12 px-1.5 py-0.5 text-xs font-medium", `tone-${type.tone}`)}>
          <Icon aria-hidden className="size-3 text-(--tone)" />
          {type.label}
        </span>
        <span className="font-mono text-xs text-muted-foreground">
          {issue.githubNumber ? `#${issue.githubNumber}` : `DC-${issue.id}`}
        </span>
      </div>

      <h3 className="text-sm font-medium break-words">{issue.title}</h3>

      {issue.labels.length > 0 && (
        <ul aria-label="Labels" className="flex flex-wrap gap-1">
          {issue.labels.map((label) => (
            <li key={label} className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              {label}
            </li>
          ))}
        </ul>
      )}

      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2 pr-9 text-xs text-muted-foreground">
        <span className={cn("inline-flex items-center gap-1.5", `tone-${priority.tone}`)}>
          <span aria-hidden className="size-2 rounded-full bg-(--tone)" />
          {priority.label}
          <span className="sr-only">priority</span>
        </span>
        {issue.dueDate && (
          <span className="inline-flex items-center gap-1">
            <CalendarIcon aria-hidden className="size-3" />
            <span className="sr-only">Due</span>
            {dateFormat.format(new Date(`${issue.dueDate}T00:00:00Z`))}
          </span>
        )}
        {issue.assignee && issue.status !== "done" && !isRunning(issue) && (
          <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 font-medium text-foreground">
            <BotIcon aria-hidden className="size-3 text-success" />
            {issue.assignee}
          </span>
        )}
      </div>

      {isRunning(issue) && issue.run && (
        <p role="status" className="flex items-center gap-1.5 pr-9 text-xs font-medium">
          <Spinner className="size-3" />
          {AGENT_DEFAULTS[issue.run.agentKey].name}{" "}
          {issue.run.status === "queued" ? "is queued" : `is working · turn ${issue.run.turns} of ${issue.run.maxTurns}`}
        </p>
      )}
      {!isRunning(issue) && issue.pr && (
        <p className="flex items-center gap-1.5 pr-9 text-xs font-medium">
          <GitPullRequestIcon aria-hidden className={cn("size-3.5 shrink-0", issue.pr.failed ? "text-destructive" : "text-success")} />
          {issue.pr.failed ? `PR #${issue.pr.number} could not be merged` : `PR #${issue.pr.number} created, ready to merge`}
        </p>
      )}
      {!isRunning(issue) && !issue.pr && issue.agentNote && (
        <p className="line-clamp-3 pr-9 text-xs break-words text-muted-foreground" title={issue.agentNote}>
          {issue.agentNote}
        </p>
      )}
    </article>
  );
}
