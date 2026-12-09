import { useEffect, useRef, useState } from "react"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { normalize } from "@/lib/contact-network/model"
import { exactSheet, searchSheets, type indexSheet } from "@/lib/contact-network/search"

export type Index = ReturnType<typeof indexSheet>[]
type Props = { index: Index; choose: (page: number, query: string) => void; current?: number }

function matchTitle(title: string, q: string) {
  const at = normalize(title).indexOf(q)
  if (!q || at < 0) return title
  return (
    <>
      {title.slice(0, at)}
      <mark>{title.slice(at, at + q.length)}</mark>
      {title.slice(at + q.length)}
    </>
  )
}

function excerpt(text: string, q: string) {
  const pos = normalize(text).indexOf(q)
  if (!q || pos < 0) return null
  const start = Math.max(0, pos - 36)
  const end = pos + q.length
  return (
    <span className="block text-sm text-foreground/80">
      {start > 0 && "…"}
      {text.slice(start, pos)}
      <mark>{text.slice(pos, end)}</mark>
      {text.slice(end, end + 50)}
      {end + 50 < text.length && "…"}
    </span>
  )
}

export function ReaderSearch({ index, choose, current }: Props) {
  const inDrawer = current !== undefined
  const [query, setQuery] = useState("")
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const q = normalize(query)
  const problem = Boolean(index[0]?.code)
  const label = (p: Index[number]) => (p.code === "p0" ? "Обзор" : (p.code ?? String(p.number)))
  const results = searchSheets(index, q)
  // Prefer the actual product over cross-references in contents and tables.
  const rank = (p: Index[number]) => (exactSheet(p, q) ? 0 : normalize(p.title).includes(q) ? 1 : 2)
  if (q) results.sort((a, b) => rank(a) - rank(b))
  const visible = inDrawer || (expanded && Boolean(q))
  useEffect(() => {
    if (inDrawer && !q) {
      const el = list.current?.querySelector<HTMLElement>('[aria-current="page"]')
      if (el && list.current) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 3
    }
  }, [inDrawer, current, q])
  useEffect(() => {
    if (!expanded || inDrawer) return
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setExpanded(false)
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [expanded, inDrawer])
  function pick(n: number) {
    setExpanded(false)
    input.current?.blur()
    choose(n, q)
  }
  return (
    <div
      ref={root}
      className={inDrawer ? "flex min-h-0 flex-1 flex-col" : "relative min-w-0 flex-1"}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setExpanded(false)
      }}
    >
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-2.5 size-4" />
        <Input
          ref={input}
          aria-label={
            problem
              ? inDrawer
                ? "Поиск в документе"
                : "Поиск по документу"
              : inDrawer
                ? "Поиск в альбоме"
                : "Поиск по альбому"
          }
          placeholder={inDrawer ? "Номер, обозначение или текст" : problem ? "Поиск по документу" : "Поиск по альбому"}
          className="bg-card px-9"
          value={query}
          autoComplete="off"
          onFocus={() => setExpanded(true)}
          onClick={() => setExpanded(true)}
          onChange={(e) => {
            globalThis.CSS?.highlights?.delete("album-match")
            setQuery(e.target.value)
            setActive(0)
            setExpanded(true)
            if (list.current) list.current.scrollTop = 0
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && visible && !inDrawer) {
              e.preventDefault()
              e.stopPropagation()
              setExpanded(false)
              return
            }
            if (!visible || !results.length) return
            if (e.key === "Enter") {
              e.preventDefault()
              pick(results[active].number)
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault()
              const next = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length
              setActive(next)
              list.current?.querySelectorAll("button")[next]?.scrollIntoView({ block: "nearest" })
            }
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Очистить поиск"
            className="absolute right-0 top-0 grid size-9 place-items-center"
            onClick={() => {
              setQuery("")
              setActive(0)
              input.current?.focus()
              globalThis.CSS?.highlights?.delete("album-match")
            }}
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {visible && (
        <div
          className={
            inDrawer
              ? "mt-3 flex min-h-0 flex-1 flex-col"
              : "absolute inset-x-0 top-full z-20 mt-1 rounded-lg border bg-card shadow-lg"
          }
        >
          <p role="status" className="px-3 py-2 text-sm">
            {results.length
              ? (q ? "Найдено страниц · " : "Всего страниц · ") + results.length
              : "Ничего не найдено. Измените запрос."}
          </p>
          <div
            ref={list}
            className={
              "relative divide-y overflow-y-auto overscroll-contain " + (inDrawer ? "flex-1" : "max-h-[48dvh]")
            }
          >
            {results.map((p, i) => (
              <button
                type="button"
                key={p.number}
                aria-label={label(p) + " " + p.title}
                aria-current={current === p.number ? "page" : undefined}
                className={
                  "flex w-full items-baseline gap-3 p-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent " +
                  (current === p.number || (q && i === active) ? "bg-muted font-medium" : "")
                }
                onClick={() => pick(p.number)}
              >
                <span className="min-w-8 shrink-0 text-right font-semibold tabular-nums text-secondary">
                  {label(p)}
                </span>
                <span className="min-w-0 wrap-anywhere">
                  {matchTitle(p.title, q)}
                  {q && !normalize(p.title).includes(q) && excerpt(p.preview, q)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
