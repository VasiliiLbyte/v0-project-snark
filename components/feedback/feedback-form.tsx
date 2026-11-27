"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { captureFeedbackViewport, feedbackCanvasBlob } from "@/components/feedback/capture-viewport"
import { submitFeedback } from "@/components/feedback/client"
import { ScreenshotEditor } from "@/components/feedback/screenshot-editor"
import { Button } from "@/components/ui/button"
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  feedbackDescriptionMax, feedbackImageMaxBytes, feedbackImageMaxPixels, feedbackKindLabels,
  type FeedbackFileKind, type FeedbackKind,
} from "@/types/feedback"

export function FeedbackForm({ onClose, onCloseAutoFocus }: { onClose: () => void; onCloseAutoFocus: (event: Event) => void }) {
  const [kind, setKind] = useState<FeedbackKind>("bug")
  const [description, setDescription] = useState("")
  const [source, setSource] = useState<HTMLCanvasElement | null>(null)
  const [captureNumber, setCaptureNumber] = useState(0)
  const [manual, setManual] = useState<{ file: File; url: string } | null>(null)
  const [error, setError] = useState("")
  const [imageError, setImageError] = useState("")
  const [capturing, setCapturing] = useState(false)
  const [checkingFile, setCheckingFile] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<{ id: string; number: number } | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const requestId = useRef<string | undefined>(undefined)
  const pagePath = useRef(typeof window === "undefined" ? "/" : window.location.pathname)

  useEffect(() => {
    return () => { if (manual) URL.revokeObjectURL(manual.url) }
  }, [manual])

  async function capture() {
    setImageError("")
    setCapturing(true)
    try {
      const viewport = document.querySelector<HTMLElement>("[data-feedback-viewport]")
      if (!viewport) throw new Error("Страница недоступна")
      setSource(await captureFeedbackViewport(viewport))
      setCaptureNumber((number) => number + 1)
    } catch {
      setImageError("Не удалось сделать снимок. Можно загрузить готовое изображение или отправить текст.")
    } finally {
      setCapturing(false)
    }
  }

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ""
    setImageError("")
    if (!["image/png", "image/jpeg"].includes(file.type) || !file.size || file.size > feedbackImageMaxBytes) {
      setImageError("Выберите изображение PNG или JPEG до 8 МБ.")
      return
    }
    setCheckingFile(true)
    try {
      const bitmap = await createImageBitmap(file)
      const pixels = bitmap.width * bitmap.height
      bitmap.close()
      if (pixels > feedbackImageMaxPixels) throw new Error("Изображение должно быть не больше 20 мегапикселей.")
      setManual({ file, url: URL.createObjectURL(file) })
    } catch (error) {
      setImageError(error instanceof Error && error.message.startsWith("Изображение")
        ? error.message : "Не удалось открыть изображение. Выберите другой файл.")
    } finally {
      setCheckingFile(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!description.trim() || busy || capturing || checkingFile) return
    setBusy(true)
    setError("")
    try {
      const images: { kind: FeedbackFileKind; blob: Blob }[] = []
      if (canvas.current) images.push({ kind: "screenshot", blob: await feedbackCanvasBlob(canvas.current) })
      if (manual) images.push({ kind: "upload", blob: manual.file })
      requestId.current ??= crypto.randomUUID()
      setSaved(await submitFeedback({ requestId: requestId.current, kind, description, pagePath: pagePath.current, images }))
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось отправить обращение.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogContent className="z-[80] max-h-[90dvh] max-w-[calc(100%-1rem)] overflow-auto p-4 sm:max-w-2xl sm:p-6"
      overlayClassName="z-[80]" closeLabel="Закрыть форму" showQuickTools={false} onCloseAutoFocus={onCloseAutoFocus}>
      <DialogTitle>Замечания и предложения</DialogTitle>
      <DialogDescription>Расскажите, что произошло или что можно улучшить в портале.</DialogDescription>
      {saved ? (
        <div className="space-y-3">
          <p role="status">Спасибо! Обращение № {saved.number} принято.</p>
          <Button asChild><Link href={`/profile/feedback/${saved.id}`} onClick={onClose}>Открыть обращение</Link></Button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <fieldset className="space-y-4" disabled={busy}>
            <div className="space-y-1.5">
              <Label htmlFor="feedback-kind">Тип обращения</Label>
              <select id="feedback-kind" value={kind} onChange={(event) => setKind(event.target.value as FeedbackKind)}
                className="h-9 w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring">
                {Object.entries(feedbackKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="feedback-description">Описание</Label>
              <Textarea id="feedback-description" required maxLength={feedbackDescriptionMax} value={description}
                onChange={(event) => setDescription(event.target.value)} />
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Можно приложить снимок и один файл с устройства. PNG или JPEG до 8 МБ каждый.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => void capture()} disabled={capturing}>
                  {capturing ? "Делаем снимок…" : source ? "Переснять экран" : "Сделать снимок экрана"}
                </Button>
                <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={checkingFile}>
                  {manual ? "Заменить изображение" : "Загрузить изображение"}
                </Button>
                <Input ref={input} type="file" hidden accept="image/png,image/jpeg" aria-label="Файл с устройства"
                  onChange={(event) => void pickFile(event)} />
              </div>
              {imageError && <p role="alert" className="text-sm text-destructive">{imageError}</p>}
              {source && <div className="space-y-2">
                <ScreenshotEditor key={captureNumber} source={source} canvasRef={canvas} />
                <Button type="button" variant="ghost" size="sm" onClick={() => setSource(null)}>Убрать снимок</Button>
              </div>}
              {manual && <div className="flex flex-wrap items-center gap-2">
                <Image src={manual.url} width={80} height={60} unoptimized className="h-15 w-20 rounded object-contain"
                  alt="Изображение с устройства" />
                <span className="wrap-anywhere text-sm">{manual.file.name}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setManual(null)}>Убрать файл</Button>
              </div>}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button asChild variant="ghost"><Link href="/profile/feedback" onClick={onClose}>Мои обращения</Link></Button>
            <Button type="submit" disabled={!description.trim() || busy || capturing || checkingFile}>
              {busy ? "Отправляем…" : "Отправить"}
            </Button>
          </div>
        </form>
      )}
    </DialogContent>
  )
}
