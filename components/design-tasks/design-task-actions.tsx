"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { DesignTaskAssigneeField, DesignTaskFilesField } from "@/components/design-tasks/design-task-fields"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { designTaskErrorMessage, DesignTaskRequestError, requestDesignTask, uploadDesignTaskFiles } from "@/lib/design-tasks/client"
import type { DesignTaskDetail, DesignTaskPerson } from "@/types/design-tasks"

type FormAction = "submit" | "return" | "reassign"
const labels: Record<FormAction, string> = { submit: "Отправить на согласование", return: "Вернуть на доработку", reassign: "Сменить исполнителя" }

export function DesignTaskActions({ task, people, userId }: { task: DesignTaskDetail; people: DesignTaskPerson[]; userId: string }) {
  const router = useRouter()
  const [form, setForm] = useState<FormAction | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [refreshing, refresh] = useTransition()
  const [error, setError] = useState("")
  const requestId = useRef("")
  const disabled = saving || refreshing
  const candidates = people.filter(({ id }) => id !== task.assigneeId && id !== userId)

  function open(action: FormAction | null) {
    setForm(action)
    setFiles([])
    setError("")
    requestId.current = crypto.randomUUID()
  }

  async function save(action: FormAction | "start" | "approve", data?: FormData) {
    if (disabled) return
    const text = String(data?.get("text") ?? "").trim()
    if (action === "submit" && !text && !files.length) {
      setError("Добавьте комментарий или файл результата")
      return
    }
    setSaving(true)
    setError("")
    const id = form ? requestId.current : crypto.randomUUID()
    try {
      const payload = { action, version: task.version, requestId: id }
      const fields = action === "submit" ? { text, files: await uploadDesignTaskFiles(files, { requestId: id, taskId: task.id, version: task.version }) }
        : action === "return" ? { text } : action === "reassign" ? { assigneeId: data?.get("assigneeId") } : {}
      await requestDesignTask(`/api/design-tasks/${task.id}`, "PATCH", { ...payload, ...fields })
      open(null)
      refresh(() => router.refresh())
    } catch (error) {
      setError(designTaskErrorMessage(error))
      if (error instanceof DesignTaskRequestError && error.status === 409) refresh(() => router.refresh())
    } finally {
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form) void save(form, new FormData(event.currentTarget))
  }

  if (!task.actions.some((action) => action !== "comment")) return null
  return (
    <section aria-label="Действия с задачей" className="space-y-3">
      {form ? (
        <form onSubmit={submit} className="space-y-3 rounded-lg border bg-card p-3 sm:p-4">
          <h3 className="font-semibold">{labels[form]}</h3>
          <fieldset disabled={disabled} className="min-w-0 space-y-3">
            {form === "reassign" ? <DesignTaskAssigneeField id="design-task-new-assignee" people={candidates} disabled={disabled} /> : (
              <div className="grid gap-2">
                <Label htmlFor="design-task-action-note">{form === "submit" ? "Комментарий к результату" : "Что нужно исправить"}</Label>
                <Textarea id="design-task-action-note" name="text" rows={3} maxLength={8000} required={form === "return"} />
              </div>
            )}
            {form === "submit" && <DesignTaskFilesField id="design-task-result" label="Файлы результата" files={files} onChange={setFiles} />}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={disabled || (form === "reassign" && !candidates.length)}>{saving ? "Сохраняем…" : labels[form]}</Button>
            <Button type="button" variant="ghost" disabled={disabled} onClick={() => open(null)}>Отмена</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {task.actions.includes("start") && <Button type="button" variant="outline" disabled={disabled} onClick={() => void save("start")}>Взять в работу</Button>}
          {task.actions.includes("submit") && <Button type="button" disabled={disabled} onClick={() => open("submit")}>{labels.submit}</Button>}
          {task.actions.includes("approve") && <Button type="button" disabled={disabled} onClick={() => void save("approve")}>{saving ? "Сохраняем…" : "Принять результат"}</Button>}
          {task.actions.includes("return") && <Button type="button" variant="outline" disabled={disabled} onClick={() => open("return")}>{labels.return}</Button>}
          {task.actions.includes("reassign") && <Button type="button" variant="outline" disabled={disabled || !candidates.length} onClick={() => open("reassign")}>{labels.reassign}</Button>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive wrap-anywhere">{error}</p>}
    </section>
  )
}

export function DesignTaskComment({ taskId }: { taskId: string }) {
  const router = useRouter()
  const [text, setText] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const requestId = useRef("")

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !text.trim()) return
    setSaving(true)
    setError("")
    requestId.current ||= crypto.randomUUID()
    try {
      await requestDesignTask(`/api/design-tasks/${taskId}`, "PATCH", { action: "comment", requestId: requestId.current, text })
      setText("")
      requestId.current = ""
      router.refresh()
    } catch (error) {
      setError(designTaskErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="grid gap-2" onSubmit={(event) => void send(event)}>
      <Label htmlFor="design-task-comment">Комментарий</Label>
      <Textarea id="design-task-comment" rows={3} value={text} required maxLength={8000} disabled={saving} onChange={(event) => {
        setText(event.target.value)
        requestId.current = ""
      }} />
      {error && <p role="alert" className="text-sm text-destructive wrap-anywhere">{error}</p>}
      <div className="flex justify-end"><Button type="submit" disabled={saving || !text.trim()}>Отправить комментарий</Button></div>
    </form>
  )
}
