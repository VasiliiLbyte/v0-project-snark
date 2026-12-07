"use client"

import { useRef, useState, type FormEvent } from "react"
import { Plus } from "lucide-react"
import { DesignTaskAssigneeField, DesignTaskDateField, DesignTaskFilesField } from "@/components/design-tasks/design-task-fields"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { designTaskErrorMessage, requestDesignTask, uploadDesignTaskFiles } from "@/lib/design-tasks/client"
import type { DesignTaskPerson } from "@/types/design-tasks"

export function DesignTaskCreate({ authorName, people, onCreated }: { authorName: string; people: DesignTaskPerson[]; onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const requestId = useRef("")

  function show(next: boolean) {
    if (saving) return
    setOpen(next)
    setFiles([])
    setError("")
    if (next) requestId.current = crypto.randomUUID()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    setError("")
    try {
      const attachments = await uploadDesignTaskFiles(files, { requestId: requestId.current })
      const { item } = await requestDesignTask<{ item: { id: string } }>("/api/design-tasks", "POST", {
        requestId: requestId.current, title: form.get("title"), description: form.get("description"),
        assigneeId: form.get("assigneeId"), dueDate: form.get("dueDate") || null, files: attachments,
      })
      setOpen(false)
      setFiles([])
      onCreated(item.id)
    } catch (error) {
      setError(designTaskErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild><Button disabled={!people.length}><Plus /> Поставить задачу</Button></DialogTrigger>
      <DialogContent closeLabel="Закрыть форму" className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Новая задача</DialogTitle>
          <DialogDescription>Постановщик — {authorName}. Задача появится в очереди выбранного конструктора.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <fieldset disabled={saving} className="min-w-0 space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="design-task-title">Название задачи</Label>
              <Input id="design-task-title" name="title" required maxLength={200} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="design-task-description">Суть задачи</Label>
              <Textarea id="design-task-description" name="description" rows={4} maxLength={8000} placeholder="Что нужно сделать и какой результат ожидается?" />
            </div>
            <DesignTaskAssigneeField id="design-task-assignee" people={people} disabled={saving} />
            <DesignTaskDateField />
            <DesignTaskFilesField id="design-task-source" label="Исходные файлы" files={files} onChange={setFiles} />
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive wrap-anywhere">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" disabled={saving} onClick={() => show(false)}>Отмена</Button>
            <Button type="submit" disabled={saving}>{saving ? "Сохраняем…" : "Поставить задачу"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
