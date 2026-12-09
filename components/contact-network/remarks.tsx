import { useLayoutEffect, useRef, useState } from "react"
import { DrawingViewer } from "./drawing-viewer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  remarkKinds,
  sheetLabel,
  maxLength,
  normalize,
  subject,
  type Target,
  type Sheet,
  type Point,
  type Remark,
} from "@/lib/contact-network/model"
import { useDocument } from "./document-context"
import { failure, useRequest } from "./client"
import { ExportButton, remarkDate } from "./remark-selection"

const field = "w-full min-w-0 truncate rounded-md border bg-card p-2 text-sm"
export function Entries({
  items,
  select,
  pages,
  inline = false,
  selected,
}: {
  selected?: string
  inline?: boolean
  items: Remark[]
  select: (r: Remark) => void
  pages?: Sheet[]
}) {
  return (
    <div data-feedback-private className="grid min-w-0 gap-2">
      {items.map((r) => (
        <button
          key={r.id}
          id={inline ? "remark-" + r.id : undefined}
          data-remark-id={r.id}
          aria-current={selected === r.id ? true : undefined}
          onClick={() => select(r)}
          className="min-w-0 scroll-mt-44 rounded-lg border p-3 text-left text-sm wrap-anywhere hover:bg-muted aria-current:border-accent aria-current:bg-accent/10 focus:ring-2 focus:ring-accent"
        >
          {pages && <strong className="mb-1 block">{subject(pages, r)}</strong>}
          <span className="font-semibold text-secondary">
            {r.kind}
            {r.point ? " · Метка на рисунке" : ""}
          </span>
          <span className="block whitespace-pre-wrap py-1">{r.message}</span>
          <span className="text-xs">
            {r.author} · {remarkDate.format(new Date(r.createdAt))} мск
          </span>
        </button>
      ))}
    </div>
  )
}
export type RegistryPlace = { q: string; kind: string; page: string; author: string; id: string; offset: number }
export function Registry({
  pages,
  items,
  select,
  all,
  place,
  refresh,
}: {
  pages: Sheet[]
  items: Remark[]
  select: (r: Remark, place: RegistryPlace) => void
  all: boolean
  place: RegistryPlace | null
  refresh: () => void
}) {
  const doc = useDocument()
  const kinds = [...new Set([...remarkKinds(doc, true), ...remarkKinds(doc, false)])]
  const [q, search] = useState(place?.q ?? ""),
    [kind, type] = useState(place?.kind ?? ""),
    [page, number] = useState(place?.page ?? ""),
    [author, person] = useState(all ? (place?.author ?? "") : "")
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const dialog = list.current?.closest<HTMLElement>('[role="dialog"]')
    if (!dialog || !place) return
    const row = list.current?.querySelector<HTMLElement>('[data-remark-id="' + place.id + '"]')
    if (!row) return
    dialog.scrollTop = row.offsetTop - place.offset
    row.focus({ preventScroll: true })
  }, [place])
  function choose(r: Remark) {
    const row = list.current?.querySelector<HTMLElement>('[data-remark-id="' + r.id + '"]')
    const dialog = row?.closest<HTMLElement>('[role="dialog"]')
    const offset = row && dialog ? row.offsetTop - dialog.scrollTop : 0
    select(r, { q, kind, page, author, id: r.id, offset })
  }
  const visible = items.filter(
    (r) =>
      (!kind || kind === r.kind) &&
      (!page || String(r.page ?? 0) === page) &&
      (!author || (r.authorId ?? "removed") === author) &&
      normalize([r.author, r.message, subject(pages, r)].join(" ")).includes(normalize(q)),
  )
  return (
    <>
      {all && <ExportButton refresh={refresh} />}
      <Input
        aria-label="Поиск замечаний"
        placeholder="Текст, изделие или автор"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        <select className={field} aria-label="Вид замечания" value={kind} onChange={(e) => type(e.target.value)}>
          <option value="">Все виды</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select className={field} aria-label="Страница" value={page} onChange={(e) => number(e.target.value)}>
          <option value="">Все страницы</option>
          <option value="0">{subject(pages, { page: null, point: null })}</option>
          {pages
            .filter((p) => p.code !== "p0")
            .map((p) => (
              <option key={p.number} value={p.number}>
                {sheetLabel(p)} · {p.title}
              </option>
            ))}
        </select>
        {all && (
          <select className={field} aria-label="Автор" value={author} onChange={(e) => person(e.target.value)}>
            <option value="">Все авторы</option>
            {[
              ...new Map(
                items.map((r) => [r.authorId ?? "removed", [r.author, r.department].filter(Boolean).join(" · ")]),
              ),
            ]
              .sort((a, b) => a[1].localeCompare(b[1], "ru"))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        )}
      </div>
      <p className="text-sm">{visible.length ? "Найдено замечаний · " + visible.length : "Замечаний нет"}</p>
      <div ref={list}>
        <Entries items={visible} pages={pages} select={choose} selected={place?.id} />
      </div>
    </>
  )
}
export function Compose({ target, saved, code }: { target: Target; saved: () => void; code?: string }) {
  const album = useDocument()
  const kinds = remarkKinds(album, target.page !== null)
  const [message, write] = useState(""),
    [kind, choose] = useState<string>(target.page ? kinds[0] : "Предложение"),
    [busy, wait] = useState(false),
    [error, report] = useState("")
  const request = useRequest()
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        wait(true)
        report("")
        try {
          await request(album.api, "POST", {
            ...target,
            edition: album.edition,
            kind,
            message,
            ...("count" in album ? { documentId: album.id, cardCode: code ?? null } : {}),
          })
          saved()
        } catch (e) {
          report(failure(e))
        } finally {
          wait(false)
        }
      }}
    >
      <label>
        Вид замечания
        <select className={field} value={kind} onChange={(e) => choose(e.target.value)}>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Текст замечания
        <Textarea
          rows={4}
          required
          maxLength={maxLength}
          value={message}
          onChange={(e) => write(e.target.value)}
          placeholder="Что нужно исправить или дополнить?"
        />
      </label>
      <p className="text-sm">Ваше имя и замечание увидят сотрудники с правом просмотра всех замечаний.</p>
      {error && <p role="alert">{error}</p>}
      <Button disabled={busy || !message.trim()}>Отправить замечание</Button>
    </form>
  )
}

export function Drawing({
  page,
  figure,
  items,
  highlight,
  onSelect,
  saved,
}: {
  page: Sheet
  figure: number
  items: Remark[]
  highlight?: string
  onSelect: (id: string) => void
  saved: () => void
}) {
  const [mark, setMark] = useState<Point | null>(null)
  const image = page.figures[figure]
  const notes = items.filter((r) => r.point?.figure === figure)
  const current = notes.find((r) => r.id === highlight)
  return (
    <>
      <DrawingViewer
        image={image}
        figure={figure}
        notes={notes}
        mark={mark}
        onMark={setMark}
        selected={current?.point}
      />
      {mark ? (
        <Compose code={page.code} target={{ page: page.number, point: mark }} saved={saved} />
      ) : (
        <>
          {current && (
            <p className="wrap-anywhere rounded-md border-l-4 border-orange-500 bg-muted p-3">{current.message}</p>
          )}
          <Entries items={notes} selected={highlight} select={(r) => onSelect(r.id)} />
        </>
      )}
    </>
  )
}
