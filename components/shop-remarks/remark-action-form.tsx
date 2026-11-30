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
import { SHOP_REMARK_NO_DEPARTMENT_LABEL, type ShopRemarkAction, type ShopRemarkDepartment, type ShopRemarkDetail, type ShopRemarkTechnologist } from "@/types/shop-remarks"

const noDepartment = "no-department"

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
    case "assign": {
      const department = get("assigneeDepartmentId")
      return {
        assigneeDepartmentId: department === noDepartment ? null : department,
        assigneeId: get("assigneeId"), plannedDate: get("plannedDate"), decision: get("decision"), reason: get("reason"),
      }
    }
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

export function RemarkActionForm({ action, remark, technologists, departments, today, refreshing, onRefresh, onSaved, onCancel }: {
  action: ShopRemarkAction; remark: ShopRemarkDetail; technologists: ShopRemarkTechnologist[]; departments: ShopRemarkDepartment[]; today: string;
  refreshing: boolean; onRefresh: () => void; onSaved: () => void; onCancel?: () => void;
}) {
  const [plannedDate, setPlannedDate] = useState(remark.plannedDate ?? today)
  const [department, setDepartment] = useState("")
  const [assignee, setAssignee] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<Extract<ShopRemarkRequestResult, { ok: false }> & { version: number } | null>(null)
  const isStale = error?.status === 409 && error.version === remark.version
  const available = technologists.filter(({ id }) => id !== remark.assigneeId)
  const candidates = available.filter(({ departmentId }) => (departmentId ?? noDepartment) === department)
  const assignmentIncomplete = action === "assign" && !candidates.some(({ id }) => id === assignee)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || refreshing || isStale || assignmentIncomplete) return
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

      {action === "assign" && (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="remark-assignee-department">Подразделение назначения</Label>
            <Select name="assigneeDepartmentId" value={department} required onValueChange={(value) => {
              setDepartment(value)
              setAssignee("")
            }}>
              <SelectTrigger id="remark-assignee-department" className="w-full bg-card"><SelectValue placeholder="Выберите подразделение" /></SelectTrigger>
              <SelectContent>
                {departments.map(({ id, name, parentName }) => (
                  <SelectItem key={id} value={id}>{parentName ? `${name} · ${parentName}` : name}</SelectItem>
                ))}
                {available.some(({ departmentId }) => departmentId === null) && (
                  <SelectItem value={noDepartment}>{SHOP_REMARK_NO_DEPARTMENT_LABEL}</SelectItem>
                )}
              </SelectContent>
            </Select>
            {department && candidates.length === 0 && <p role="status" className="text-sm text-muted-foreground">
              В этом подразделении нет доступных исполнителей. Выберите другое подразделение.
            </p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="remark-assignee">Исполнитель</Label>
            <Select name="assigneeId" value={assignee} onValueChange={setAssignee} disabled={candidates.length === 0} required>
              <SelectTrigger id="remark-assignee" className="w-full bg-card"><SelectValue placeholder={department ? "Выберите исполнителя" : "Сначала выберите подразделение"} /></SelectTrigger>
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
      )}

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
        <Button type="submit" disabled={saving || refreshing || isStale || assignmentIncomplete}>
          {saving ? "Сохраняем…" : submitLabels[action]}
        </Button>
        {isStale && <Button type="button" variant="outline" disabled={refreshing} onClick={onRefresh}>Обновить карточку</Button>}
        {onCancel && <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>Отмена</Button>}
      </div>
    </form>
  )
}
