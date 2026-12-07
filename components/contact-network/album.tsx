"use client"
import Link from "next/link"
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import { BookOpen, List, MessageSquarePlus, MessagesSquare } from "lucide-react"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"
import { album, subject, type Sheet, type Remark, type Review } from "@/lib/contact-network/model"
import { useQuickTools } from "@/components/quick-tools/quick-tools-provider"
import { indexSheet, searchSheets } from "@/lib/contact-network/search"
import { reviewRefresh } from "./review-refresh"
import { Content } from "./sheet"
import { Compose, Drawing, Entries, Registry } from "./remarks"
import { failure, useRequest } from "./client"

type Panel =
  | { mode: "index" | "registry" }
  | { mode: "write"; page: number | null }
  | { mode: "drawing"; page: number; figure: number; highlight?: string }
function Index({ index, go }: { index: ReturnType<typeof indexSheet>[]; go: (n: number) => void }) {
  const [query, search] = useState("")
  const visible = searchSheets(index, query)
  return (
    <>
      <Input
        aria-label="Поиск в альбоме"
        placeholder="Страница, обозначение или название"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="max-h-[55vh] divide-y overflow-auto">
        {visible.length === 0
          ? "Ничего не найдено"
          : visible.map((p) => (
              <button
                key={p.number}
                className="flex w-full gap-3 p-3 text-left hover:bg-muted"
                onClick={() => go(p.number)}
              >
                <span className="w-9 shrink-0 text-right font-semibold">{p.number}</span>
                {p.title}
              </button>
            ))}
      </div>
    </>
  )
}
export function Album({ pages }: { pages: Sheet[] }) {
  const [panel, show] = useState<Panel | null>(null),
    [review, setReview] = useState<Review | null>(null),
    [error, report] = useState("")
  // Keep the floating portal launcher outside the album dialog and its drawing surface.
  const registerDialog = useQuickTools()?.registerDialog
  const dialogId = useId()
  const open = panel !== null
  useLayoutEffect(() => {
    if (open) return registerDialog?.(dialogId)
  }, [open, registerDialog, dialogId])
  const request = useRequest()
  const reload = useRef<(() => void) | null>(null)
  useEffect(() => {
    let generation = 0
    const refresh = reviewRefresh(async () => {
      const id = ++generation
      try {
        const result = await request<Review>(album.api)
        if (id === generation) {
          setReview(result)
          report("")
        }
      } catch (e) {
        if (id === generation) {
          setReview(null)
          report(failure(e))
        }
      }
    })
    reload.current = refresh.now
    refresh.now()
    window.addEventListener("focus", refresh.resume)
    window.addEventListener("pageshow", refresh.resume)
    return () => {
      generation++
      reload.current = null
      refresh.cancel()
      window.removeEventListener("focus", refresh.resume)
      window.removeEventListener("pageshow", refresh.resume)
    }
  }, [request])
  // A fresh navigation can reset the native fragment scroll during hydration.
  // Wait for notes above the target and font metrics to settle before aligning it.
  const ready = review !== null || !!error
  useEffect(() => {
    const hash = window.location.hash
    if (!ready || !/^#sheet-\d+$/.test(hash)) return
    let cancelled = false
    void document.fonts.ready.then(() => {
      if (!cancelled && window.location.hash === hash) {
        document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" })
      }
    })
    return () => {
      cancelled = true
    }
  }, [ready])
  const index = useMemo(() => pages.map(indexSheet), [pages])
  const byPage = useMemo(() => {
    const map = new Map<number, Remark[]>()
    for (const r of review?.items ?? []) {
      const n = r.page ?? 0
      if (!map.has(n)) map.set(n, [])
      map.get(n)?.push(r)
    }
    return map
  }, [review])
  const title = review?.all ? "Все замечания" : "Мои замечания"
  const go = useCallback((page: number, r?: Remark) => {
    show(r?.point ? { mode: "drawing", page, figure: r.point.figure, highlight: r.id } : null)
    requestAnimationFrame(() => {
      const el = document.getElementById(r && !r.point ? "remark-" + r.id : "sheet-" + page)
      const group = el?.closest("details")
      if (group) group.open = true
      el?.scrollIntoView({ block: "start" })
      if (!r?.point) el?.focus({ preventScroll: true })
    })
  }, [])
  const select = useCallback((r: Remark) => go(r.page ?? 0, r), [go])
  function saved() {
    show(null)
    toast({ title: "Замечание отправлено" })
    reload.current?.()
  }
  const write = useCallback((page: number | null) => show({ mode: "write", page }), [])
  const sheets = useMemo(
    () =>
      pages.map((page) => {
        const items = byPage.get(page.number) ?? []
        return (
          <article
            key={page.number}
            id={"sheet-" + page.number}
            tabIndex={-1}
            aria-label={"Страница " + page.number}
            className="scroll-mt-32 rounded-xl border border-t-4 bg-card p-4 shadow-sm md:scroll-mt-20 md:p-8"
            style={{ borderTopColor: page.color }}
          >
            <header className="mb-5 flex items-baseline justify-between gap-2 text-sm font-semibold text-primary">
              <span>{page.group || "Макет M3"}</span>
              <span className="shrink-0">С. {page.number}</span>
            </header>
            <Content
              page={page}
              items={items}
              open={(figure) => show({ mode: "drawing", page: page.number, figure })}
            />
            <footer className="mt-6 space-y-3 border-t pt-4">
              <Button variant="outline" onClick={() => write(page.number)}>
                <MessageSquarePlus />
                Оставить замечание
              </Button>
              <Entries inline items={items} select={select} />
            </footer>
          </article>
        )
      }),
    [pages, byPage, select, write],
  )
  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-12">
      <Link href="/documents" className="text-sm underline">
        Документы
      </Link>
      <div className="sticky top-0 z-10 mt-3 flex flex-wrap gap-2 [&_button]:max-sm:grow [&_button]:max-sm:px-2 [&_button]:max-sm:text-xs rounded-lg border bg-card p-2 shadow-sm">
        <Button variant="outline" onClick={() => show({ mode: "index" })}>
          <List />
          <span className="sr-only sm:not-sr-only">Оглавление и поиск</span>
          <span className="sm:hidden" aria-hidden>
            Поиск
          </span>
        </Button>
        <Button variant="outline" onClick={() => write(null)}>
          <MessageSquarePlus />
          Общее замечание
        </Button>
        <Button
          onClick={() => {
            reload.current?.()
            show({ mode: "registry" })
          }}
        >
          <MessagesSquare />
          {title}
          <span data-feedback-private>{review ? " · " + review.items.length : ""}</span>
        </Button>
      </div>
      {error && (
        <p role="alert">
          Замечания недоступны. {error} <Button onClick={() => reload.current?.()}>Повторить</Button>
        </p>
      )}
      <section id="sheet-0" className="scroll-mt-48 space-y-2">
        <p className="flex items-center gap-2 text-sm">
          <BookOpen className="size-5" />
          Макет {album.edition} от {album.date} · Страниц в альбоме — {pages.length}
        </p>
        <p className="text-sm">
          Оставьте замечание к странице или откройте рисунок, чтобы отметить точное место. Пустые поля означают, что
          данных нет или источники расходятся.
        </p>
        {byPage.has(0) && (
          <details data-feedback-private className="rounded-lg border bg-card p-3">
            <summary className="cursor-pointer font-semibold">
              Замечания к альбому в целом · {byPage.get(0)?.length}
            </summary>
            <Entries inline items={byPage.get(0) ?? []} select={select} />
          </details>
        )}
      </section>

      {sheets}
      <Dialog
        open={!!panel}
        onOpenChange={(v) => {
          if (!v) show(null)
        }}
      >
        {panel && (
          <DialogContent
            closeLabel="Закрыть"
            showQuickTools={false}
            className="max-h-[90dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:max-w-3xl sm:p-6"
          >
            <DialogTitle className="pr-8 wrap-anywhere">
              {panel.mode === "index"
                ? "Оглавление и поиск"
                : panel.mode === "registry"
                  ? title
                  : panel.mode === "write"
                    ? "Оставить замечание"
                    : "Рисунок"}
            </DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {panel.mode === "write"
                ? subject(pages, { page: panel.page, point: null })
                : panel.mode === "drawing"
                  ? "С. " + panel.page + " · " + pages[panel.page - 1].figures[panel.figure].label
                  : album.title}
            </DialogDescription>
            {panel.mode === "index" && <Index index={index} go={go} />}
            {panel.mode === "registry" &&
              (error ? (
                <p role="alert">{error}</p>
              ) : review ? (
                <Registry pages={pages} items={review.items} all={review.all} select={select} />
              ) : (
                <p>Загрузка…</p>
              ))}
            {panel.mode === "write" && <Compose target={{ page: panel.page, point: null }} saved={saved} />}
            {panel.mode === "drawing" && (
              <Drawing
                page={pages[panel.page - 1]}
                figure={panel.figure}
                items={byPage.get(panel.page) ?? []}
                highlight={panel.highlight}
                saved={saved}
              />
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
