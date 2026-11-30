"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { v4 as uuid } from "uuid"
import { RemarkFields, RemarkFormError, readRemarkFields } from "@/components/shop-remarks/remark-fields"
import { RemarkFileFields } from "@/components/shop-remarks/remark-file-fields"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { toast } from "@/hooks/use-toast"
import { shopRemarkMoscowNow } from "@/lib/shop-remarks/policy"
import { shopRemarksHref, submitRemarkRequest, type ShopRemarkRequestResult } from "@/lib/shop-remarks/ui"
import { uploadRemarkFiles } from "@/lib/shop-remarks/upload-files"
import type { ShopRemarkListQuery } from "@/lib/validators/shop-remarks"

export function CreateRemarkDialog({ query, today }: { query: ShopRemarkListQuery; today: string }) {
  const router = useRouter()
  const [draft, setDraft] = useState<(ReturnType<typeof shopRemarkMoscowNow> & { requestId: string }) | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<Extract<ShopRemarkRequestResult, { ok: false }> | null>(null)

  function changeOpen(open: boolean) {
    if (saving) return
    setError(null)
    setDraft(open ? { requestId: uuid(), ...shopRemarkMoscowNow() } : null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || saving) return
    const form = new FormData(event.currentTarget)
    setError(null)
    setSaving(true)
    const uploaded = await uploadRemarkFiles("/api/shop-remarks/registration-files/presign", { requestId: draft.requestId }, form)
    if (!uploaded.ok) {
      setSaving(false)
      setError(uploaded)
      return
    }
    const fields = readRemarkFields(form)
    const submittedAt = shopRemarkMoscowNow()
    const receivedTime = draft.date !== submittedAt.date && fields.receivedTime === draft.time ? submittedAt.time : fields.receivedTime
    const result = await submitRemarkRequest("/api/shop-remarks", "POST", {
      ...fields, receivedTime, requestId: draft.requestId,
      ...(uploaded.item.length ? { registrationFiles: uploaded.item } : {}),
    })
    setSaving(false)
    if (!result.ok) {
      setError(result)
      return
    }
    setDraft(null)
    toast({ title: `Замечание № ${result.item.number} зарегистрировано` })
    router.push(shopRemarksHref(query, result.item.id), { scroll: false })
  }

  return (
    <Dialog open={draft !== null} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button className="max-sm:w-full"><Plus />Зарегистрировать замечание</Button></DialogTrigger>
      <DialogContent closeLabel="Закрыть форму" className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-2xl">
        <DialogHeader className="pr-5 text-left">
          <DialogTitle>Новое замечание</DialogTitle>
          <DialogDescription>Укажите объект и опишите, что обнаружили в цеху.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={saving}>
            <RemarkFields prefix="new-remark" today={draft?.date ?? today} defaultReceivedTime={draft?.time} />
          </fieldset>
          <RemarkFileFields stage="registration" saving={saving} />
          {error && <RemarkFormError result={error} />}
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button variant="outline" type="button" disabled={saving} onClick={() => changeOpen(false)}>Отмена</Button>
            <Button type="submit" disabled={saving}>{saving ? "Сохраняем…" : "Зарегистрировать"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
