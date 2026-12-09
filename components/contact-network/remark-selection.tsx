import { useLayoutEffect, useRef, useState } from "react"
import { ArrowLeft, Download, X } from "lucide-react"
import { toast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { useDocument } from "./document-context"
import { type Remark } from "@/lib/contact-network/model"
import { failure, usePortalResponse } from "./client"

export const remarkDate = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  dateStyle: "short",
  timeStyle: "short",
})

export function ExportButton({ refresh }: { refresh: () => void }) {
  const album = useDocument()
  const request = usePortalResponse()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function download() {
    setBusy(true)
    setError("")
    try {
      const response = await request(album.api + "/remarks/export")
      const filename = response.headers.get("content-disposition")?.match(/filename="([\w.-]+\.json)"/)?.[1]
      if (!filename || !response.headers.get("content-type")?.startsWith("application/json"))
        throw new Error("Портал не вернул файл замечаний. Повторите попытку.")
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement("a")
      link.href = url
      link.download = filename
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      }
    } catch (e) {
      const message = failure(e)
      setError(message)
      toast({ variant: "destructive", title: "Не удалось скачать замечания", description: message })
      refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-1">
      <Button className="h-auto min-h-9 w-full whitespace-normal sm:w-auto" disabled={busy} onClick={download}>
        <Download />
        {busy ? "Готовим файл…" : "Скачать все замечания (JSON)"}
      </Button>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </div>
  )
}

export function SelectedRemark({ remark, back, dismiss }: { remark: Remark; back: () => void; dismiss: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [long, setLong] = useState(false)
  const text = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const el = text.current!
    if (expanded) return
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [expanded, remark.message])
  return (
    <aside
      aria-label="Выбранное замечание"
      data-feedback-private
      className="my-4 min-w-0 rounded-lg border border-accent border-l-4 bg-accent/10 p-3 text-left text-sm text-card-foreground"
    >
      <div className="flex items-start justify-between gap-2">
        <strong className="pt-1 text-secondary">Выбранное замечание · {remark.kind}</strong>
        <Button variant="ghost" size="icon-sm" aria-label="Снять выделение" onClick={dismiss}>
          <X />
        </Button>
      </div>
      <p ref={text} className={"whitespace-pre-wrap wrap-anywhere " + (expanded ? "" : "line-clamp-3")}>
        {remark.message}
      </p>
      {long && (
        <Button
          variant="link"
          className="h-auto px-0 py-1"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Свернуть" : "Показать полностью"}
        </Button>
      )}
      <p className="my-2 text-xs">
        {remark.author} · {remarkDate.format(new Date(remark.createdAt))} мск
      </p>
      <Button variant="outline" size="sm" className="max-w-full whitespace-normal" onClick={back}>
        <ArrowLeft />К списку замечаний
      </Button>
    </aside>
  )
}
