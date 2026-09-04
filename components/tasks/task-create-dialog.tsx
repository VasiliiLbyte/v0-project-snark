"use client"

import { useState } from "react"
import { Paperclip } from "lucide-react"
import { EmployeePicker } from "@/components/shared/employee-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { TASK_PRIORITY_LABEL, TASK_PRIORITY_OPTIONS } from "@/lib/portal-data/tasks-ui"
import type { Employee, TaskPriority } from "@/types/portal"

interface TaskCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employees: Employee[]
  applyDuePreset: (preset: "today" | "tomorrow" | "week") => string
  onCreate: (payload: {
    title: string
    description?: string
    priority?: TaskPriority
    dueDate?: string
    assigneeId?: string | null
    watcherIds?: string[]
    file?: File | null
  }) => Promise<void>
}

export function TaskCreateDialog({
  open,
  onOpenChange,
  employees,
  applyDuePreset,
  onCreate,
}: TaskCreateDialogProps) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [priority, setPriority] = useState<TaskPriority>("medium")
  const [dueDate, setDueDate] = useState("")
  const [assigneeId, setAssigneeId] = useState<string | null>(null)
  const [watcherIds, setWatcherIds] = useState<string[]>([])
  const [selectedWatcherId, setSelectedWatcherId] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setTitle("")
    setDescription("")
    setPriority("medium")
    setDueDate("")
    setAssigneeId(null)
    setWatcherIds([])
    setSelectedWatcherId(null)
    setFile(null)
    setError(null)
  }

  const submit = async () => {
    if (!title.trim()) {
      setError("Укажите название задачи")
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await onCreate({
        title,
        description,
        priority,
        dueDate,
        assigneeId,
        watcherIds,
        file,
      })
      reset()
    } catch {
      setError("Не удалось создать задачу")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) reset()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Новая задача</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="new-task-title">Название *</Label>
            <Input id="new-task-title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-task-desc">Описание</Label>
            <Textarea id="new-task-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Приоритет</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_PRIORITY_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {TASK_PRIORITY_LABEL[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-task-due">Срок</Label>
              <div className="mb-1 flex gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => setDueDate(applyDuePreset("today"))}>
                  Сегодня
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setDueDate(applyDuePreset("tomorrow"))}>
                  Завтра
                </Button>
              </div>
              <Input id="new-task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Исполнитель</Label>
            <EmployeePicker employees={employees} value={assigneeId} onChange={setAssigneeId} />
          </div>
          <div className="space-y-1.5">
            <Label>Наблюдатели</Label>
            <div className="mb-2 flex flex-wrap gap-1">
              {watcherIds.map((id) => {
                const employee = employees.find((item) => item.userId === id)
                return (
                  <Badge key={id} variant="secondary" className="gap-1">
                    {employee?.name ?? id}
                    <button type="button" onClick={() => setWatcherIds((prev) => prev.filter((w) => w !== id))}>
                      ×
                    </button>
                  </Badge>
                )
              })}
            </div>
            <div className="flex gap-2">
              <EmployeePicker
                employees={employees.filter((e) => e.userId !== assigneeId && !watcherIds.includes(e.userId))}
                value={selectedWatcherId}
                onChange={setSelectedWatcherId}
                placeholder="Добавить"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (selectedWatcherId && !watcherIds.includes(selectedWatcherId)) {
                    setWatcherIds((prev) => [...prev, selectedWatcherId])
                    setSelectedWatcherId(null)
                  }
                }}
              >
                Добавить
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-2">
              <Paperclip className="size-4" />
              Файл
            </Label>
            <Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="button" disabled={submitting} onClick={() => void submit()}>
            Создать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
