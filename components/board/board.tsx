"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { AlertCircleIcon, ChevronDownIcon, PlusIcon } from "lucide-react";
import { deleteIssueAction, moveIssueAction, runIssueAction, stopIssueAction } from "@/app/dashboard/board/actions";
import { BoardColumn } from "@/components/board/board-column";
import { IssueCardBody } from "@/components/board/issue-card";
import { IssueDialog, type DialogTarget } from "@/components/board/issue-dialog";
import { SyncControls } from "@/components/board/sync-controls";
import { TYPE_ICONS } from "@/components/board/type-icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ISSUE_STATUSES, ISSUE_TYPES, STATUS_META, TYPE_META, type BoardIssue, type IssueStatus } from "@/lib/issues";
import { cn } from "@/lib/utils";

/** The column of whatever is being hovered: a column itself or a card in one. */
function statusOf(items: BoardIssue[], id: UniqueIdentifier): IssueStatus | undefined {
  if (ISSUE_STATUSES.includes(id as IssueStatus)) return id as IssueStatus;
  return items.find((item) => item.id === id)?.status;
}

/** Left and right jump a whole column; up and down move between cards. */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  const { collisionRect, droppableRects } = args.context;
  if (!step || !collisionRect) return sortableKeyboardCoordinates(event, args);

  event.preventDefault();
  const center = collisionRect.left + collisionRect.width / 2;
  const current = ISSUE_STATUSES.findIndex((status) => {
    const rect = droppableRects.get(status);
    return rect && center >= rect.left && center <= rect.right;
  });
  const target = current < 0 ? undefined : droppableRects.get(ISSUE_STATUSES[current + step]);
  // Level with the first card of that column.
  return target && { x: target.left + (target.width - collisionRect.width) / 2, y: target.top + 52 };
};

export function Board({
  workspaceId,
  workspaceName,
  repoFullName,
  issues,
}: {
  workspaceId: number;
  workspaceName: string;
  repoFullName: string;
  issues: BoardIssue[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(issues);
  const [source, setSource] = useState<BoardIssue[] | null>(issues);
  const [saving, setSaving] = useState(0);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<DialogTarget | null>(null);
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<BoardIssue | null>(null);
  const [busyIds, setBusyIds] = useState<number[]>([]);

  // Take new server data, but not while a move is being dragged or saved,
  // so the card doesn't jump back.
  if (source !== issues && saving === 0 && activeId === null) {
    setSource(issues);
    setItems(issues);
  }

  // Agents move cards in the background, so keep looking while one is working.
  // A finished run with no note is about to hand over to the next agent.
  const working = issues.some(
    ({ run, status, agentNote }) =>
      run?.status === "queued" || run?.status === "running" || (run?.status === "succeeded" && status !== "done" && !agentNote),
  );
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [working, router]);

  const sensors = useSensors(
    // A small distance or delay keeps clicks and touch scrolling working.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    // Space drags; Enter is left for opening the card.
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const active = items.find((item) => item.id === activeId);
  const titleOf = (id: UniqueIdentifier) => items.find((item) => item.id === id)?.title ?? "card";
  const columnName = (id: UniqueIdentifier) => {
    const status = statusOf(items, id);
    return status ? STATUS_META[status].label : "the board";
  };

  // Moves the card into another column as soon as it's dragged over it.
  function dragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    setItems((current) => {
      const from = statusOf(current, active.id);
      const to = statusOf(current, over.id);
      if (!from || !to || from === to) return current;
      const moved = current.find((item) => item.id === active.id)!;
      const next = current.filter((item) => item.id !== active.id);
      const overIndex = next.findIndex((item) => item.id === over.id);
      next.splice(overIndex < 0 ? next.length : overIndex, 0, { ...moved, status: to });
      return next;
    });
  }

  function dragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over) return setItems(source ?? issues);

    let next = items;
    const from = next.findIndex((item) => item.id === active.id);
    const to = next.findIndex((item) => item.id === over.id);
    if (from >= 0 && to >= 0 && next[from].status === next[to].status) next = arrayMove(next, from, to);
    setItems(next);

    const moved = next.find((item) => item.id === active.id);
    if (!moved) return;
    const index = next.filter((item) => item.status === moved.status).indexOf(moved);
    const before = (source ?? issues).find((item) => item.id === moved.id);
    const oldIndex = (source ?? issues).filter((item) => item.status === before?.status).findIndex((item) => item.id === moved.id);
    if (before?.status === moved.status && oldIndex === index && saving === 0) return;

    void save(moved.id, moved.status, index);
  }

  async function save(id: number, status: IssueStatus, index: number) {
    setError(undefined);
    setSaving((count) => count + 1);
    let failure: string | undefined;
    try {
      failure = (await moveIssueAction(workspaceId, id, status, index)).error;
    } catch {
      failure = "We couldn't save that move. Please try again.";
    }
    if (failure) {
      setError(failure);
      // Drop the optimistic order and reload what was actually saved.
      setSource(null);
      router.refresh();
    }
    setSaving((count) => count - 1);
  }

  async function change(id: number, action: typeof runIssueAction, failure: string) {
    setError(undefined);
    setBusyIds((ids) => [...ids, id]);
    try {
      setError((await action(workspaceId, id)).error);
    } catch {
      setError(failure);
    }
    setBusyIds((ids) => ids.filter((busy) => busy !== id));
  }

  return (
    <div data-wide className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Board</h1>
          <p className="text-sm text-muted-foreground">
            {items.length} {items.length === 1 ? "card" : "cards"} in {workspaceName}. Drag cards to move them.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SyncControls workspaceId={workspaceId} />
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button className="h-10 px-4" />}>
              <PlusIcon />
              Create
              <ChevronDownIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {ISSUE_TYPES.map((type) => {
                const Icon = TYPE_ICONS[type];
                return (
                  <DropdownMenuItem key={type} onClick={() => setDialog({ type })}>
                    <Icon className={cn("text-(--tone)", `tone-${TYPE_META[type].tone}`)} />
                    New {TYPE_META[type].label.toLowerCase()}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {items.length === 0 && (
        <p className="rounded-xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
          No cards yet. Issues from <span className="font-mono">{repoFullName}</span> appear here.
        </p>
      )}

      <DndContext
        id="board"
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={({ active }) => setActiveId(Number(active.id))}
        onDragOver={dragOver}
        onDragEnd={dragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setItems(source ?? issues);
        }}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Press Enter to open the card. Press Space to pick it up, use the arrow keys to move it, Space to drop it, or Escape to cancel.",
          },
          announcements: {
            onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
            onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} is over ${columnName(over.id)}.` : undefined),
            onDragEnd: ({ active, over }) =>
              over ? `Dropped ${titleOf(active.id)} in ${columnName(over.id)}.` : `Dropped ${titleOf(active.id)}.`,
            onDragCancel: ({ active }) => `Cancelled moving ${titleOf(active.id)}.`,
          },
        }}
      >
        <div className="relative grid auto-cols-[minmax(16rem,1fr)] grid-flow-col items-stretch gap-4 overflow-x-auto pb-2">
          {ISSUE_STATUSES.map((status) => (
            <BoardColumn
              key={status}
              status={status}
              issues={items.filter((item) => item.status === status)}
              onAdd={() => setDialog({ type: "feature", status })}
              onOpen={(issue) => setDialog({ type: issue.type, issue })}
              busyIds={busyIds}
              onAddNew={(issue) => setDialog({ type: issue.type, status: issue.status })}
              onDelete={setDeleting}
              onRun={(issue) => void change(issue.id, runIssueAction, "We couldn't start that card. Please try again.")}
              onStop={(issue) => void change(issue.id, stopIssueAction, "We couldn't stop that agent. Please try again.")}
            />
          ))}
        </div>
        <DragOverlay>
          {active && <IssueCardBody issue={active} className="rotate-2 cursor-grabbing shadow-lg" />}
        </DragOverlay>
      </DndContext>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this card?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.githubNumber
                ? `#${deleting.githubNumber} is removed from the board. The issue stays on GitHub.`
                : `DC-${deleting?.id} is deleted permanently.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) void change(deleting.id, deleteIssueAction, "We couldn't delete that card. Please try again.");
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <IssueDialog workspaceId={workspaceId} target={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
