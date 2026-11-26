"use client"

import { useState, type FormEvent } from "react"
import { RemarkDateField, RemarkFields, RemarkFormError, readRemarkFields } from "@/components/shop-remarks/remark-fields"
import { RemarkFileFields } from "@/components/shop-remarks/remark-file-fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { remarkFormValue, submitRemarkRequest, type ShopRemarkRequestResult } from "@/lib/shop-remarks/ui"
import { uploadRemarkFiles } from "@/lib/shop-remarks/upload-files"
import type { ShopRemarkAction, ShopRemarkDetail, ShopRemarkTechnologist } from "@/types/shop-remarks"

const submitLabels: Record<ShopRemarkAction, string> = {
  edit: "Сохранить исправления",
  assign: "Сохранить назначение",
  change_due: "Сохранить срок",
  start: "Взять в работу",
  resolve: "Завершить",
  reject: "Подтвердить отклонение",
  handoff: "Сохранить сведения",
}

function actionFields(action: ShopRemarkAction, form: FormData) {
  const get = (field: string) => remarkFormValue(form, field)
  switch (action) {
    case "edit": return readRemarkFields(form)
    case "assign": return { assigneeId: get("assigneeId"), plannedDate: get("plannedDate"), decision: get("decision"), reason: get("reason") }
    case "change_due": return { plannedDate: get("plannedDate"), reason: get("reason") }
    case "start": return {}
    case "resolve": return { actualDate: get("actualDate"), resolution: get("resolution") }
    case "reject": return { reason: get("reason") }
    case "handoff": return { handoffDate: get("handoffDate"), noticeNumber: get("noticeNumber") }
  }
}

function ReasonField({ label = "Причина" }: { label?: string }) {
  return <div className="grid gap-2">
    <Label htmlFor="remark-action-reason">{label}</Label>
    <Textarea id="remark-action-reason" name="reason" maxLength={2000} required className="bg-card" />
  </div>
}

export function RemarkActionForm({ action, remark, technologists, today, refreshing, onRefresh, onSaved, onCancel }: {
  action: ShopRemarkAction; remark: ShopRemarkDetail; technologists: ShopRemarkTechnologist[]; today: string;
  refreshing: boolean; onRefresh: () => void; onSaved: () => void; onCancel?: () => void;
}) {
  const [plannedDate, setPlannedDate] = useState(remark.plannedDate ?? today)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<Extract<ShopRemarkRequestResult, { ok: false }> & { version: number } | null>(null)
  const isStale = error?.status === 409 && error.version === remark.version
  const candidates = technologists.filter(({ id }) => id !== remark.assigneeId)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || refreshing || isStale) return
    const form = new FormData(event.currentTarget)
    setError(null)
    setSaving(true)
    const uploaded = action === "resolve"
      ? await uploadRemarkFiles(`/api/shop-remarks/${remark.id}/result-files/presign`, { version: remark.version }, form)
      : null
    if (uploaded && !uploaded.ok) {
      setSaving(false)
      setError({ ...uploaded, version: remark.version })
      return
    }
    const result = await submitRemarkRequest(`/api/shop-remarks/${remark.id}`, "PATCH", {
      action, version: remark.version, ...actionFields(action, form),
      ...(uploaded?.item.length ? { resultFiles: uploaded.item } : {}),
    })
    setSaving(false)
    if (!result.ok) {
      setError({ ...result, version: remark.version })
      return
    }
    onSaved()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {action === "edit" && <RemarkFields prefix="edit-remark" today={today} remark={remark} />}

      {action === "assign" && (candidates.length > 0 ? (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="remark-assignee">Исполнитель</Label>
            <Select name="assigneeId" required>
              <SelectTrigger id="remark-assignee" className="w-full bg-card"><SelectValue placeholder="Выберите исполнителя" /></SelectTrigger>
              <SelectContent>{candidates.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <RemarkDateField id="remark-assignment-date" name="plannedDate" label="Плановая дата" value={plannedDate}
            min={remark.receivedDate} onChange={setPlannedDate} required />
          {!!remark.plannedDate && plannedDate !== remark.plannedDate && <ReasonField label="Причина изменения срока" />}
          <div className="grid gap-2">
            <Label htmlFor="remark-decision">Решение координатора</Label>
            <Textarea id="remark-decision" name="decision" defaultValue={remark.decision ?? undefined} maxLength={2000} className="bg-card" />
          </div>
        </div>
      ) : <p className="text-sm">В списке пилота нет доступных исполнителей.</p>)}

      {action === "change_due" && <>
        <RemarkDateField id="remark-new-due" name="plannedDate" label="Новая плановая дата" value={remark.plannedDate ?? today}
          min={remark.receivedDate} required />
        <ReasonField label="Причина изменения срока" />
      </>}

      {action === "resolve" && <>
        <RemarkDateField id="remark-actual" name="actualDate" label="Фактическая дата" value={today} min={remark.receivedDate} max={today} required />
        <div className="grid gap-2">
          <Label htmlFor="remark-resolution">Что сделано</Label>
          <Textarea id="remark-resolution" name="resolution" maxLength={4000} required className="min-h-24 bg-card" />
        </div>
        <RemarkFileFields stage="result" saving={saving} />
      </>}

      {action === "reject" && <ReasonField label="Причина отклонения" />}

      {action === "handoff" && <>
        <RemarkDateField id="remark-handoff-date" name="handoffDate" label="Дата передачи в ОГТ–ОГК" value={remark.handoffDate ?? today}
          min={remark.receivedDate} max={today} required />
        <div className="grid gap-2">
          <Label htmlFor="remark-notice-number">Номер извещения</Label>
          <Input id="remark-notice-number" name="noticeNumber" defaultValue={remark.noticeNumber ?? undefined} maxLength={150} className="bg-card" />
        </div>
      </>}

      {error && (error.status !== 409 || isStale) && <RemarkFormError result={error} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || refreshing || isStale || (action === "assign" && candidates.length === 0)}>
          {saving ? "Сохраняем…" : submitLabels[action]}
        </Button>
        {isStale && <Button type="button" variant="outline" disabled={refreshing} onClick={onRefresh}>Обновить карточку</Button>}
        {onCancel && <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>Отмена</Button>}
      </div>
    </form>
  )
}
