"use client"

import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SHOP_REMARK_RESULT_FILE_FORMATS, SHOP_REMARK_RESULT_FILE_KINDS, type ShopRemarkFileStage, type ShopRemarkResultFileKind } from "@/types/shop-remarks"

function RemarkFileField({ kind, stage }: { kind: ShopRemarkResultFileKind; stage: ShopRemarkFileStage }) {
  const format = SHOP_REMARK_RESULT_FILE_FORMATS[kind]
  const [fileName, setFileName] = useState("")
  const fileInput = useRef<HTMLInputElement>(null)
  const revisionInput = useRef<HTMLInputElement>(null)
  const title = kind === "drawing" ? "КД в PDF, JPG/JPEG или PNG" : "3D-модель в STEP/STP (необязательно)"
  const fieldId = `remark-${stage}-${kind}`

  function clear() {
    if (fileInput.current) fileInput.current.value = ""
    if (revisionInput.current) revisionInput.current.value = ""
    setFileName("")
    fileInput.current?.focus()
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div className="grid min-w-0 gap-2">
          <Label id={`${fieldId}-label`} htmlFor={fieldId}>{title}</Label>
          <div className="relative min-w-0">
            <input ref={fileInput} id={fieldId} type="file" name={kind} className="peer sr-only"
              aria-labelledby={`${fieldId}-label`} aria-describedby={`${fieldId}-name`}
              accept={Object.keys(format.mediaTypes).map((extension) => `.${extension}`).join(",")}
              onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")} />
            <label htmlFor={fieldId}
              className="flex h-9 min-w-0 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:cursor-default peer-disabled:opacity-50">
              <span className="shrink-0 font-medium">Выбрать файл</span>
              <span id={`${fieldId}-name`} aria-live="polite" className="truncate text-foreground/75">{fileName || "Файл не выбран"}</span>
            </label>
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${fieldId}-revision`}>{kind === "drawing" ? "Ревизия КД" : "Ревизия модели"}</Label>
          <Input ref={revisionInput} id={`${fieldId}-revision`} name={`${kind}Revision`} className="bg-card"
            disabled={!fileName} required={!!fileName} maxLength={80} />
        </div>
      </div>
      {fileName && <Button type="button" variant="ghost" size="sm" onClick={clear}>Убрать {format.label}</Button>}
    </div>
  )
}

export function RemarkFileFields({ stage, saving }: { stage: ShopRemarkFileStage; saving: boolean }) {
  return (
    <fieldset disabled={saving} className="min-w-0 space-y-4 rounded-lg border px-4 pb-4">
      <legend className="px-2 text-sm font-semibold">{stage === "registration" ? "Исходные файлы" : "Файлы результата"}</legend>
      <p className="text-sm text-foreground/75">Оба файла необязательны. Можно приложить только КД или только модель. Укажите ревизию каждого вложения. До 50 МБ на файл.</p>
      {SHOP_REMARK_RESULT_FILE_KINDS.map((kind) => <RemarkFileField key={kind} kind={kind} stage={stage} />)}
    </fieldset>
  )
}
