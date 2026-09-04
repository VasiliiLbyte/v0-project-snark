"use client"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, TASK_STATUS_OPTIONS } from "@/lib/portal-data/tasks-ui"
import { isTaskOverdue } from "@/lib/tasks/overdue"
import { cn } from "@/lib/utils"
import type { PortalTask, TaskStatus } from "@/types/portal"

interface TaskListViewProps {
  tasks: PortalTask[]
  focusIndex: number
  selectedIds: Set<string>
  onOpen: (taskId: string) => void
  onToggleSelect: (taskId: string) => void
  onStatusChange: (taskId: string, status: TaskStatus) => void
}

function formatDate(value: string | null): string {
  if (!value) return "—"
  try {
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
      new Date(value)
    )
  } catch {
    return value
  }
}

export function TaskListView({
  tasks,
  focusIndex,
  selectedIds,
  onOpen,
  onToggleSelect,
  onStatusChange,
}: TaskListViewProps) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-lg border border-dashed py-16 text-center text-sm text-muted-foreground">
        Здесь пока нет задач. Создайте первую кнопкой «Новая задача».
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="w-8 p-2" />
            <th className="p-2 font-medium">Заголовок</th>
            <th className="p-2 font-medium">Исполнитель</th>
            <th className="p-2 font-medium">Приоритет</th>
            <th className="p-2 font-medium">Срок</th>
            <th className="p-2 font-medium">Статус</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task, index) => {
            const overdue = task.isOverdue ?? isTaskOverdue(task)
            return (
              <tr
                key={task.id}
                className={cn(
                  "border-t hover:bg-muted/30",
                  index === focusIndex && "bg-primary/5",
                  selectedIds.has(task.id) && "bg-primary/10",
                  overdue && "bg-destructive/5"
                )}
              >
                <td className="p-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(task.id)}
                    onChange={() => onToggleSelect(task.id)}
                    aria-label="Выбрать"
                  />
                </td>
                <td className="p-2">
                  <button type="button" className="line-clamp-1 text-left font-medium hover:underline" onClick={() => onOpen(task.id)}>
                    {task.title}
                  </button>
                </td>
                <td className="p-2 text-muted-foreground">{task.assigneeName ?? "—"}</td>
                <td className="p-2">{TASK_PRIORITY_LABEL[task.priority]}</td>
                <td className={cn("p-2", overdue && "font-medium text-destructive")}>{formatDate(task.dueDate)}</td>
                <td className="p-2">
                  <Select value={task.status} onValueChange={(value) => onStatusChange(task.id, value as TaskStatus)}>
                    <SelectTrigger className="h-8 w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_STATUS_OPTIONS.map((status) => (
                        <SelectItem key={status} value={status}>
                          {TASK_STATUS_LABEL[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
