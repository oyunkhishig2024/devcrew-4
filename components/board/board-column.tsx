import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { PlusIcon } from "lucide-react";
import { IssueCard } from "@/components/board/issue-card";
import { Button } from "@/components/ui/button";
import { STATUS_META, type BoardIssue, type IssueStatus } from "@/lib/issues";
import { cn } from "@/lib/utils";

export function BoardColumn({
  status,
  issues,
  onAdd,
  onOpen,
  busyIds,
  onAddNew,
  onDelete,
  onRun,
  onStop,
}: {
  status: IssueStatus;
  issues: BoardIssue[];
  onAdd: () => void;
  onOpen: (issue: BoardIssue) => void;
  busyIds: number[];
  onAddNew: (issue: BoardIssue) => void;
  onDelete: (issue: BoardIssue) => void;
  onRun: (issue: BoardIssue) => void;
  onStop: (issue: BoardIssue) => void;
}) {
  const { label, tone } = STATUS_META[status];
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={cn(
        "flex min-h-96 min-w-0 flex-col gap-3 rounded-2xl border border-(--tone)/20 bg-(--tone)/8 p-3 transition-colors",
        isOver && "border-(--tone)/60 bg-(--tone)/14",
        `tone-${tone}`,
      )}
    >
      <div className="flex items-center gap-2">
        <span aria-hidden className="size-2.5 rounded-full bg-(--tone)" />
        <h2 className="truncate text-sm font-semibold">{label}</h2>
        <span className="rounded-full bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {issues.length}
        </span>
        <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label={`Add a card to ${label}`} onClick={onAdd}>
          <PlusIcon />
        </Button>
      </div>

      <SortableContext items={issues.map((issue) => issue.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2">
          {issues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              busy={busyIds.includes(issue.id)}
              onOpen={onOpen}
              onAddNew={onAddNew}
              onDelete={onDelete}
              onRun={onRun}
              onStop={onStop}
            />
          ))}
        </ul>
      </SortableContext>

      {issues.length === 0 && (
        <p className="rounded-xl border border-dashed border-(--tone)/40 py-8 text-center text-xs text-muted-foreground">
          Drop cards here
        </p>
      )}
    </section>
  );
}
