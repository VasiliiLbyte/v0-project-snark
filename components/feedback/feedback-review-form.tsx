"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition, type FormEvent } from "react"
import { feedbackRequest } from "@/components/feedback/client"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { feedbackDescriptionMax, feedbackStatusLabels, type FeedbackStatus } from "@/types/feedback"

export function FeedbackReviewForm({ id, version, status, reply }: {
  id: string; version: number; status: FeedbackStatus; reply: string;
}) {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [nextStatus, setNextStatus] = useState(status)
  const [nextReply, setNextReply] = useState(reply)
  const [saving, setSaving] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const [error, setError] = useState("")
  const busy = saving || refreshing
  useEffect(() => setReady(true), [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !ready) return
    setSaving(true)
    setError("")
    try {
      await feedbackRequest(`/api/admin/feedback/${id}`, "PATCH", {
        version, status: nextStatus, reply: nextReply,
      })
      startRefresh(() => router.refresh())
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось сохранить изменения.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save}>
      <fieldset className="space-y-3" disabled={busy || !ready}>
        <div className="space-y-1.5">
          <Label htmlFor="feedback-status">Статус</Label>
          <select id="feedback-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value as FeedbackStatus)}
            className="h-9 min-w-40 rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring">
            {Object.entries(feedbackStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="feedback-reply">Ответ автору</Label>
          <Textarea id="feedback-reply" value={nextReply} maxLength={feedbackDescriptionMax}
            onChange={(event) => setNextReply(event.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{busy ? "Сохраняем…" : "Сохранить"}</Button>
          {error && <Button type="button" variant="outline" onClick={() => {
            setError("")
            startRefresh(() => router.refresh())
          }}>Обновить карточку</Button>}
        </div>
      </fieldset>
    </form>
  )
}
