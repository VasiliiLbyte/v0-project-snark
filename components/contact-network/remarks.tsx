import { useState } from "react"
import { Illustration } from "./illustration"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  album,
  kinds,
  maxLength,
  normalize,
  subject,
  type Target,
  type Sheet,
  type Point,
  type Remark,
} from "@/lib/contact-network/model"
import { failure, useRequest } from "./client"
import { Pin } from "./sheet"

const date = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", dateStyle: "short", timeStyle: "short" })
const field = "w-full rounded-md border bg-card p-2 text-sm"
export function Entries({
  items,
  select,
  pages,
  inline = false,
}: {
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
          onClick={() => select(r)}
          className="min-w-0 scroll-mt-44 rounded-lg border p-3 text-left text-sm wrap-anywhere hover:bg-muted focus:ring-2 focus:ring-accent"
        >
          {pages && <strong className="mb-1 block">{subject(pages, r)}</strong>}
          <span className="font-semibold text-secondary">
            {r.kind}
            {r.point ? " · Метка на рисунке" : ""}
          </span>
          <span className="block whitespace-pre-wrap py-1">{r.message}</span>
          <span className="text-xs">
            {r.author} · {date.format(new Date(r.createdAt))} мск
          </span>
        </button>
      ))}
    </div>
  )
}
export function Registry({
  pages,
  items,
  select,
  all,
}: {
  pages: Sheet[]
  items: Remark[]
  select: (r: Remark) => void
  all: boolean
}) {
  const [q, search] = useState(""),
    [kind, type] = useState(""),
    [page, number] = useState(""),
    [author, person] = useState("")
  const visible = items.filter(
    (r) =>
      (!kind || kind === r.kind) &&
      (!page || String(r.page ?? 0) === page) &&
      (!author || (r.authorId ?? "removed") === author) &&
      normalize([r.author, r.message, subject(pages, r)].join(" ")).includes(normalize(q)),
  )
  return (
    <>
      <Input
        aria-label="Поиск замечаний"
        placeholder="Текст, изделие или автор"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <select className={field} aria-label="Вид замечания" value={kind} onChange={(e) => type(e.target.value)}>
          <option value="">Все виды</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select className={field} aria-label="Страница" value={page} onChange={(e) => number(e.target.value)}>
          <option value="">Все страницы</option>
          <option value="0">Альбом в целом</option>
          {pages.map((p) => (
            <option key={p.number} value={p.number}>
              С. {p.number} · {p.title}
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
      <Entries items={visible} pages={pages} select={select} />
    </>
  )
}
export function Compose({ target, saved }: { target: Target; saved: () => void }) {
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
          await request(album.api, "POST", { ...target, edition: album.edition, kind, message })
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
const clamp = (n: number) => Math.max(0, Math.min(1, n))
export function Drawing({
  page,
  figure,
  items,
  highlight,
  saved,
}: {
  page: Sheet
  figure: number
  items: Remark[]
  highlight?: string
  saved: () => void
}) {
  const [zoom, scale] = useState(1),
    [mark, setMark] = useState<Point | null>(null),
    [selected, select] = useState(highlight)
  const image = page.figures[figure]
  const notes = items.filter((r) => r.point?.figure === figure)
  const current = notes.find((r) => r.id === selected)
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={zoom === 1} onClick={() => scale(zoom - 1)}>
          Уменьшить
        </Button>
        <Button variant="outline" disabled={zoom === 4} onClick={() => scale(zoom + 1)}>
          Увеличить
        </Button>
        <Button onClick={() => setMark(mark ? null : { figure, x: 0.5, y: 0.5 })}>
          {mark ? "Убрать метку" : "Указать место"}
        </Button>
      </div>
      {mark && (
        <p className="text-sm">Нажмите на нужное место рисунка или переместите оранжевую метку стрелками клавиатуры.</p>
      )}
      <div className="min-w-0 max-h-[46vh] overflow-auto rounded-lg border bg-white">
        <button
          type="button"
          disabled={!mark}
          aria-label="Положение метки"
          className="relative mx-auto block disabled:cursor-default enabled:cursor-crosshair"
          style={{ width: zoom * 100 + "%", maxWidth: zoom * Math.min(850, (500 * image.width) / image.height) }}
          onClick={(e) => {
            if (!e.detail) return
            const b = e.currentTarget.getBoundingClientRect()
            setMark({ figure, x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) })
          }}
          onKeyDown={(e) => {
            if (!mark) return
            const moves: Record<string, number[]> = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowUp: [0, -1],
              ArrowDown: [0, 1],
            }
            const delta = moves[e.key]
            if (delta) {
              e.preventDefault()
              setMark({ figure, x: clamp(mark.x + delta[0] / 100), y: clamp(mark.y + delta[1] / 100) })
            }
          }}
        >
          <Illustration image={image} />
          {notes.map((r) => r.point && <Pin key={r.id} point={r.point} />)}
          {mark ? <Pin point={mark} selected /> : current?.point && <Pin point={current.point} selected />}
        </button>
      </div>
      {mark ? (
        <Compose target={{ page: page.number, point: mark }} saved={saved} />
      ) : (
        <>
          {current && (
            <p className="wrap-anywhere rounded-md border-l-4 border-orange-500 bg-muted p-3">{current.message}</p>
          )}
          <Entries items={notes} select={(r) => select(r.id)} />
        </>
      )}
    </>
  )
}
