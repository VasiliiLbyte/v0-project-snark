"use client"

import { useState } from "react"
import { useDroppable } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { Plus } from "lucide-react"
import { KanbanCard } from "@/components/tasks/kanban-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { TASK_STATUS_ACCENT, TASK_STATUS_LABEL } from "@/lib/portal-data/tasks-ui"
import { cn } from "@/lib/utils"
import type { PortalTask, TaskStatus } from "@/types/portal"

interface KanbanColumnProps {
  status: TaskStatus
  items: PortalTask[]
  selectedIds: Set<string>
  onOpen: (taskId: string) => void
  onToggleSelect: (taskId: string) => void
  onQuickCreate: (status: TaskStatus, title: string) => Promise<void>
}

export function KanbanColumn({
  status,
  items,
  selectedIds,
  onOpen,
  onToggleSelect,
  onQuickCreate,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `column:${status}`, data: { status } })
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState("")
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    const value = title.trim()
    if (!value || saving) return
    setSaving(true)
    try {
      await onQuickCreate(status, value)
      setTitle("")
      setAdding(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className={cn(
        "flex min-h-[320px] w-[280px] shrink-0 flex-col rounded-lg border bg-muted/30",
        TASK_STATUS_ACCENT[status],
        "border-t-4",
        isOver && "ring-2 ring-primary/40"
      )}
    >
      <header className="flex items-center gap-2 px-3 py-2">
        <h2 className="text-sm font-semibold">{TASK_STATUS_LABEL[status]}</h2>
        <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
          {items.length}
        </Badge>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="ml-auto size-7"
          onClick={() => setAdding(true)}
          aria-label="Добавить задачу"
        >
          <Plus className="size-4" />
        </Button>
      </header>

      <div ref={setNodeRef} className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3">
        <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
          {items.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              selected={selectedIds.has(task.id)}
              onOpen={onOpen}
              onToggleSelect={onToggleSelect}
            />
          ))}
        </SortableContext>

        {adding ? (
          <div className="rounded-md border bg-card p-2">
            <Textarea
              autoFocus
              value={title}
              rows={2}
              placeholder="Название задачи"
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault()
                  void submit()
                }
                if (event.key === "Escape") {
                  setAdding(false)
                  setTitle("")
                }
              }}
            />
            <div className="mt-2 flex gap-2">
              <Button type="button" size="sm" disabled={saving} onClick={() => void submit()}>
                Добавить
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAdding(false)
                  setTitle("")
                }}
              >
                Отмена
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" className="justify-start text-muted-foreground" onClick={() => setAdding(true)}>
            <Plus className="mr-1 size-4" />
            Добавить задачу
          </Button>
        )}
      </div>
    </section>
  )
}
