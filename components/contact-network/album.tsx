"use client"
import Link from "next/link"
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import { BookOpen, MessageSquarePlus, MessagesSquare } from "lucide-react"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Reader } from "./reader"
import { toast } from "@/hooks/use-toast"
import { album, subject, type Sheet, type Remark, type Review } from "@/lib/contact-network/model"
import { useQuickTools } from "@/components/quick-tools/quick-tools-provider"
import { reviewRefresh } from "./review-refresh"
import { Content } from "./sheet"
import { SelectedRemark } from "./remark-selection"
import { Compose, Drawing, Entries, Registry, type RegistryPlace } from "./remarks"
import { failure, useRequest } from "./client"

type Panel =
  | { mode: "registry" }
  | { mode: "write"; page: number | null }
  | { mode: "drawing"; page: number; figure: number; highlight?: string }
export function Album({ pages }: { pages: Sheet[] }) {
  const [panel, show] = useState<Panel | null>(null),
    [review, setReview] = useState<Review | null>(null),
    [error, report] = useState("")
  const [selectedId, selectId] = useState<string>()
  const [place, remember] = useState<RegistryPlace | null>(null)
  const [opening, setOpening] = useState(false)
  const selected = review?.items.find((r) => r.id === selectedId)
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
          setOpening(false)
        }
      } catch (e) {
        if (id === generation) {
          setReview(null)
          report(failure(e))
          setOpening(false)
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
  const openRegistry = useCallback((resume: boolean) => {
    if (!resume) remember(null)
    setOpening(true)
    reload.current?.()
    show({ mode: "registry" })
  }, [])
  const select = useCallback((r: Remark, from?: RegistryPlace) => {
    remember(from ?? null)
    selectId(r.id)
    show(r.point && r.page ? { mode: "drawing", page: r.page, figure: r.point.figure, highlight: r.id } : null)
    requestAnimationFrame(() => {
      const sheet = document.getElementById("sheet-" + (r.page ?? 0))
      if (!sheet) return
      const group = sheet.querySelector("details")
      if (group) group.open = true
      sheet.scrollIntoView({ block: "start" })
      if (!r.point) sheet.focus({ preventScroll: true })
    })
  }, [])
  const selection = useMemo(
    () =>
      selected ? (
        <SelectedRemark
          key={selected.id}
          remark={selected}
          back={() => openRegistry(true)}
          dismiss={() => selectId(undefined)}
        />
      ) : null,
    [selected, openRegistry],
  )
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
            <div data-sheet-content>
              <Content
                page={page}
                items={items}
                selection={selected?.page === page.number ? selection : null}
                open={(figure) => show({ mode: "drawing", page: page.number, figure })}
              />
            </div>
            <footer className="mt-6 space-y-3 border-t pt-4">
              <Button variant="outline" onClick={() => write(page.number)}>
                <MessageSquarePlus />
                Оставить замечание
              </Button>
              <Entries inline items={items} select={select} selected={selected?.id} />
            </footer>
          </article>
        )
      }),
    [pages, byPage, select, write, selected, selection],
  )
  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-12">
      <Link href="/documents" className="text-sm underline">
        Документы
      </Link>
      <Reader
        pages={pages}
        actions={
          <>
            <Button variant="outline" onClick={() => write(null)}>
              <MessageSquarePlus />
              Общее замечание
            </Button>
            <Button onClick={() => openRegistry(false)}>
              <MessagesSquare />
              {title}
              <span data-feedback-private>{review ? " · " + review.items.length : ""}</span>
            </Button>
          </>
        }
        intro={
          <>
            {error && (
              <p role="alert">
                Замечания недоступны. {error} <Button onClick={() => reload.current?.()}>Повторить</Button>
              </p>
            )}
            <section tabIndex={-1} id="sheet-0" className="scroll-mt-48 space-y-2">
              <p className="flex items-center gap-2 text-sm">
                <BookOpen className="size-5" />
                Макет {album.edition} от {album.date} · Страниц в альбоме — {pages.length}
              </p>
              <p className="text-sm">
                Оставьте замечание к странице или откройте рисунок, чтобы отметить точное место. Пустые поля означают,
                что данных нет или источники расходятся.
              </p>
              {byPage.has(0) && (
                <details data-feedback-private className="rounded-lg border bg-card p-3">
                  <summary className="cursor-pointer font-semibold">
                    Замечания к альбому в целом · {byPage.get(0)?.length}
                  </summary>
                  {selected?.page === null && selection}
                  <Entries inline items={byPage.get(0) ?? []} select={select} selected={selected?.id} />
                </details>
              )}
            </section>
          </>
        }
      >
        {sheets}
      </Reader>
      <Dialog
        open={!!panel}
        onOpenChange={(v) => {
          if (!v) show(null)
        }}
      >
        {panel && (
          <DialogContent
            key={panel.mode}
            onOpenAutoFocus={(event) => {
              if (panel.mode === "registry" && place) event.preventDefault()
            }}
            onCloseAutoFocus={(event) => {
              if (panel.mode === "registry" || panel.mode === "drawing") event.preventDefault()
            }}
            closeLabel="Закрыть"
            showQuickTools={false}
            className="max-h-[90dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:max-w-3xl sm:p-6"
          >
            <DialogTitle className="pr-8 wrap-anywhere">
              {panel.mode === "registry" ? title : panel.mode === "write" ? "Оставить замечание" : "Рисунок"}
            </DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {panel.mode === "write"
                ? subject(pages, { page: panel.page, point: null })
                : panel.mode === "drawing"
                  ? "С. " + panel.page + " · " + pages[panel.page - 1].figures[panel.figure].label
                  : album.title}
            </DialogDescription>
            {panel.mode === "registry" &&
              (opening ? (
                <p>Загрузка…</p>
              ) : error ? (
                <p role="alert">{error}</p>
              ) : review ? (
                <Registry
                  key={String(review.all)}
                  pages={pages}
                  items={review.items}
                  all={review.all}
                  select={select}
                  place={place}
                  refresh={() => reload.current?.()}
                />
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
                onSelect={(id) => {
                  selectId(id)
                  show({ ...panel, highlight: id })
                }}
                saved={saved}
              />
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
