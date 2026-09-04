"use client"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import type { TaskChecklistItem, TaskDetail } from "@/types/portal"

interface TaskChecklistSectionProps {
  task: TaskDetail
  checklistTitle: string
  onChecklistTitle: (value: string) => void
  onApply: (task: TaskDetail) => void
}

async function reload(taskId: string, onApply: (task: TaskDetail) => void) {
  const detailRes = await fetch(`/api/tasks/${taskId}`)
  if (!detailRes.ok) return
  const body = (await detailRes.json()) as { item: TaskDetail }
  if (body.item) onApply(body.item)
}

export function TaskChecklistSection({
  task,
  checklistTitle,
  onChecklistTitle,
  onApply,
}: TaskChecklistSectionProps) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">Чек-лист</h3>
      <div className="space-y-2">
        {task.checklist.map((item: TaskChecklistItem) => (
          <label key={item.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={item.isDone}
              onCheckedChange={(checked) => {
                void fetch(`/api/tasks/${task.id}/checklist/${item.id}`, {
                  method: "PATCH",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ isDone: Boolean(checked) }),
                }).then(() => reload(task.id, onApply))
              }}
            />
            <span className={item.isDone ? "text-muted-foreground line-through" : undefined}>{item.title}</span>
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={checklistTitle}
          onChange={(e) => onChecklistTitle(e.target.value)}
          placeholder="Новый пункт"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (!checklistTitle.trim()) return
            void fetch(`/api/tasks/${task.id}/checklist`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ title: checklistTitle.trim() }),
            }).then(() => {
              onChecklistTitle("")
              void reload(task.id, onApply)
            })
          }}
        >
          Добавить
        </Button>
      </div>
    </section>
  )
}
