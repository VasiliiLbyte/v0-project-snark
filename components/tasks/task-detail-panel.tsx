"use client"

import { useEffect, useState } from "react"
import { Flame } from "lucide-react"
import { TaskChecklistSection } from "@/components/tasks/task-checklist"
import { TaskDetailTabs } from "@/components/tasks/task-detail-tabs"
import { EmployeePicker } from "@/components/shared/employee-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import {
  TASK_PRIORITY_LABEL,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_LABEL,
  TASK_STATUS_OPTIONS,
} from "@/lib/portal-data/tasks-ui"
import type { Employee, TaskDetail, TaskPriority, TaskStatus } from "@/types/portal"

interface TaskDetailPanelProps {
  taskId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  employees: Employee[]
  currentUserId: string
  onChanged?: () => void
  embedded?: boolean
  initialTask?: TaskDetail
}

export function TaskDetailPanel({
  taskId,
  open,
  onOpenChange,
  employees,
  currentUserId,
  onChanged,
  embedded,
  initialTask,
}: TaskDetailPanelProps) {
  const [task, setTask] = useState<TaskDetail | null>(initialTask ?? null)
  const [title, setTitle] = useState(initialTask?.title ?? "")
  const [checklistTitle, setChecklistTitle] = useState("")
  const [commentBody, setCommentBody] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState("comments")

  useEffect(() => {
    if (initialTask) {
      setTask(initialTask)
      setTitle(initialTask.title)
    }
  }, [initialTask])

  useEffect(() => {
    if (!taskId || initialTask?.id === taskId) return
    let cancelled = false
    void (async () => {
      const response = await fetch(`/api/tasks/${taskId}`)
      if (!response.ok || cancelled) return
      const body = (await response.json()) as { item: TaskDetail | null }
      if (!cancelled && body.item) {
        setTask(body.item)
        setTitle(body.item.title)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [taskId, initialTask?.id])

  const apply = (next: TaskDetail) => {
    setTask(next)
    setTitle(next.title)
    onChanged?.()
  }

  const patch = async (payload: Record<string, unknown>) => {
    if (!task) return
    setError(null)
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? "Не удалось обновить")
      return
    }
    const body = (await response.json()) as { item: TaskDetail }
    apply(body.item)
  }

  const body = !task ? (
    <div className="p-6 text-sm text-muted-foreground">Загрузка…</div>
  ) : (
    <div className="space-y-4 p-1">
      <div className="flex items-start gap-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            if (title.trim() && title.trim() !== task.title) void patch({ title: title.trim() })
          }}
          className="text-lg font-semibold"
        />
        <Button
          type="button"
          size="icon"
          variant={task.isImportant ? "default" : "outline"}
          onClick={() => void patch({ isImportant: !task.isImportant })}
          aria-label="Важная"
        >
          <Flame className="size-4" />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>Статус</Label>
          <Select value={task.status} onValueChange={(v) => void patch({ status: v as TaskStatus })}>
            <SelectTrigger>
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
        </div>
        <div className="space-y-1">
          <Label>Приоритет</Label>
          <Select value={task.priority} onValueChange={(v) => void patch({ priority: v as TaskPriority })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_PRIORITY_OPTIONS.map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {TASK_PRIORITY_LABEL[priority]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Исполнитель</Label>
          <EmployeePicker employees={employees} value={task.assigneeId} onChange={(value) => void patch({ assigneeId: value })} />
        </div>
        <div className="space-y-1">
          <Label>Срок</Label>
          <Input
            type="date"
            value={task.dueDate?.slice(0, 10) ?? ""}
            onChange={(e) => void patch({ dueDate: e.target.value || null })}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label>Описание</Label>
        <Textarea
          rows={4}
          defaultValue={task.description ?? ""}
          onBlur={(e) => {
            const value = e.target.value
            if (value !== (task.description ?? "")) void patch({ description: value || null })
          }}
        />
      </div>

      <TaskChecklistSection
        task={task}
        checklistTitle={checklistTitle}
        onChecklistTitle={setChecklistTitle}
        onApply={apply}
      />

      {(task.subtasks?.length ?? 0) > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Подзадачи</h3>
          {task.subtasks?.map((sub) => (
            <div key={sub.id} className="flex items-center justify-between rounded border px-2 py-1 text-sm">
              <span className="line-clamp-1">{sub.title}</span>
              <Badge variant="secondary">{TASK_STATUS_LABEL[sub.status]}</Badge>
            </div>
          ))}
        </section>
      ) : null}

      <TaskDetailTabs
        task={task}
        currentUserId={currentUserId}
        tab={tab}
        commentBody={commentBody}
        onTab={setTab}
        onCommentBody={setCommentBody}
        onApply={apply}
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )

  if (embedded) return <div className="mx-auto max-w-3xl py-4">{body}</div>

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Задача</SheetTitle>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  )
}
