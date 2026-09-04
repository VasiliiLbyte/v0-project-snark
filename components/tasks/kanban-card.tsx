"use client"

import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { CheckSquare, Flame, MessageSquare, Paperclip } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { TASK_PRIORITY_STRIP } from "@/lib/portal-data/tasks-ui"
import { isTaskOverdue } from "@/lib/tasks/overdue"
import { cn } from "@/lib/utils"
import type { PortalTask } from "@/types/portal"

interface KanbanCardProps {
  task: PortalTask
  selected?: boolean
  onOpen: (taskId: string) => void
  onToggleSelect?: (taskId: string) => void
}

function formatDue(value: string | null): string {
  if (!value) return ""
  try {
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit" }).format(new Date(value))
  } catch {
    return value
  }
}

function initials(name: string | null): string {
  if (!name) return "?"
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?"
}

export function KanbanCard({ task, selected, onOpen, onToggleSelect }: KanbanCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
  })
  const overdue = task.isOverdue ?? isTaskOverdue(task)
  const due = formatDue(task.dueDate)
  const today = new Date().toISOString().slice(0, 10)
  const isToday = Boolean(task.dueDate && task.dueDate.slice(0, 10) === today)

  return (
    <TooltipProvider delayDuration={300}>
      <article
        ref={setNodeRef}
        style={{ transform: CSS.Transform.toString(transform), transition }}
        className={cn(
          "group relative cursor-grab rounded-md border bg-card p-3 shadow-sm transition active:scale-[0.99]",
          "hover:-translate-y-0.5 hover:shadow-md",
          isDragging && "z-20 cursor-grabbing opacity-90 shadow-lg",
          selected && "ring-2 ring-primary",
          overdue && "border-destructive/40"
        )}
        {...attributes}
        {...listeners}
        onClick={() => onOpen(task.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            onOpen(task.id)
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={task.title}
      >
        <div className={cn("absolute inset-y-0 left-0 w-1 rounded-l-md", TASK_PRIORITY_STRIP[task.priority])} />
        <div className="pl-2">
          <div className="flex items-start gap-2">
            {onToggleSelect ? (
              <input
                type="checkbox"
                className="mt-1 size-3.5 shrink-0"
                checked={Boolean(selected)}
                onClick={(event) => event.stopPropagation()}
                onChange={() => onToggleSelect(task.id)}
                aria-label="Выбрать задачу"
              />
            ) : null}
            <h3 className="line-clamp-2 flex-1 text-sm font-medium leading-snug">{task.title}</h3>
            {task.isImportant ? <Flame className="size-3.5 shrink-0 text-orange-500" aria-label="Важная" /> : null}
          </div>

          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Avatar className="size-6">
                    <AvatarFallback className="text-[10px]">{initials(task.assigneeName)}</AvatarFallback>
                  </Avatar>
                </span>
              </TooltipTrigger>
              <TooltipContent>{task.assigneeName ?? "Без исполнителя"}</TooltipContent>
            </Tooltip>

            {due ? (
              <Badge
                variant={overdue ? "destructive" : "secondary"}
                className={cn("h-5 px-1.5 text-[10px]", isToday && !overdue && "border-amber-500 text-amber-700")}
              >
                {due}
              </Badge>
            ) : null}

            {(task.checklistTotal ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-0.5">
                <CheckSquare className="size-3" />
                {task.checklistDone ?? 0}/{task.checklistTotal}
              </span>
            ) : null}
            {(task.commentCount ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare className="size-3" />
                {task.commentCount}
              </span>
            ) : null}
            {(task.attachmentCount ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-0.5">
                <Paperclip className="size-3" />
                {task.attachmentCount}
              </span>
            ) : null}
          </div>
          {(task.labels?.length ?? 0) > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {task.labels!.slice(0, 3).map((label) => (
                <span
                  key={label.id}
                  className="rounded px-1.5 py-0.5 text-[10px] text-white"
                  style={{ backgroundColor: label.color }}
                >
                  {label.name}
                </span>
              ))}
              {task.labels!.length > 3 ? (
                <span className="text-[10px] text-muted-foreground">+{task.labels!.length - 3}</span>
              ) : null}
            </div>
          ) : null}
        </div>
      </article>
    </TooltipProvider>
  )
}
