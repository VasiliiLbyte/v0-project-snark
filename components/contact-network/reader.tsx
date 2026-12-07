import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ChevronLeft, List, Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useQuickTools } from "@/components/quick-tools/quick-tools-provider"
import { indexSheet } from "@/lib/contact-network/search"
import type { Sheet } from "@/lib/contact-network/model"
import { ReaderSearch } from "./reader-search"
import styles from "./reader.module.css"

type Place = { page: number; fraction: number }
function position(toolbar: HTMLElement): Place {
  const y = toolbar.getBoundingClientRect().bottom + 16
  const pages = toolbar.parentElement!.querySelectorAll<HTMLElement>("article[id^=sheet-]")
  const sheet = Array.from(pages).find((el) => el.getBoundingClientRect().bottom > y) ?? pages[pages.length - 1]
  const rect = sheet.getBoundingClientRect()
  return { page: Number(sheet.id.slice(6)), fraction: (y - rect.top) / rect.height }
}

function highlight(sheet: HTMLElement, q: string, bar: HTMLElement) {
  CSS.highlights?.delete("album-match")
  if (!q || !CSS.highlights) return
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT)
  const ranges: Range[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.parentElement?.closest("footer")) continue
    const text = (node.textContent ?? "").toLowerCase().replaceAll("ё", "е")
    for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) {
      const range = new Range()
      range.setStart(node, at)
      range.setEnd(node, at + q.length)
      ranges.push(range)
    }
  }
  CSS.highlights.set("album-match", new Highlight(...ranges))
  const match = ranges[0]
  if (!match) return
  const table = match.startContainer.parentElement?.closest("table")?.parentElement
  if (table) {
    const cell = match.getBoundingClientRect()
    const box = table.getBoundingClientRect()
    if (cell.left < box.left || cell.right > box.right) table.scrollLeft += cell.left - box.left - 8
  }
  if (match.getBoundingClientRect().top > window.innerHeight - 60) {
    bar.closest("main")!.scrollTop += match.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 48
  }
}

export function Reader({
  pages,
  actions,
  intro,
  children,
}: {
  pages: Sheet[]
  actions: ReactNode
  intro: ReactNode
  children: ReactNode
}) {
  const index = useMemo(() => pages.map(indexSheet), [pages])
  const bar = useRef<HTMLDivElement>(null)
  const [current, open] = useState<number | null>(null)
  const [back, remember] = useState<(Place & { zoom: number; scroll: number }) | null>(null)
  const [zoom, setZoom] = useState(100)
  const anchor = useRef<Place | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const destination = useRef<number | null>(null)
  const drawerId = useId()
  const register = useQuickTools()?.registerDialog
  const drawer = current !== null
  useLayoutEffect(() => {
    if (drawer) return register?.(drawerId)
  }, [drawer, drawerId, register])
  useEffect(
    () => () => {
      CSS.highlights?.delete("album-match")
    },
    [],
  )
  function changeZoom(value: number) {
    if (value === zoom || !bar.current) return
    anchor.current = position(bar.current)
    setZoom(value)
  }
  useLayoutEffect(() => {
    const place = anchor.current
    const toolbar = bar.current
    if (!place || !toolbar) return
    anchor.current = null
    const rect = document.getElementById("sheet-" + place.page)!.getBoundingClientRect()
    toolbar.closest("main")!.scrollTop +=
      rect.top + rect.height * place.fraction - toolbar.getBoundingClientRect().bottom - 16
  }, [zoom])
  function savePlace() {
    remember({ ...position(bar.current!), zoom, scroll: bar.current!.closest("main")!.scrollTop })
  }
  function choose(page: number, q: string) {
    savePlace()
    destination.current = page
    open(null)
    requestAnimationFrame(() => {
      const sheet = document.getElementById("sheet-" + page)
      if (!sheet || !bar.current) return
      sheet.scrollIntoView({ block: "start" })
      sheet.focus({ preventScroll: true })
      highlight(sheet, q, bar.current)
    })
  }
  function returnToPage() {
    if (!back) return
    const sheet = document.getElementById("sheet-" + back.page)!
    const toolbar = bar.current!
    const rect = sheet.getBoundingClientRect()
    const main = toolbar.closest("main")!
    main.scrollTop =
      zoom === back.zoom
        ? back.scroll
        : main.scrollTop + rect.top + rect.height * back.fraction - toolbar.getBoundingClientRect().bottom - 16
    sheet.focus({ preventScroll: true })
    CSS.highlights?.delete("album-match")
    remember(null)
  }
  return (
    <>
      <div
        ref={bar}
        className="sticky top-0 z-10 mt-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 shadow-sm"
      >
        <div className="flex min-w-0 flex-1 basis-full items-center gap-2 lg:basis-64">
          <ReaderSearch index={index} choose={choose} />
          <Button
            ref={trigger}
            aria-expanded={drawer}
            aria-haspopup="dialog"
            aria-label="Оглавление и поиск"
            title="Открыть оглавление"
            className="shrink-0 2xl:absolute 2xl:left-full 2xl:ml-3 2xl:shadow-md"
            onClick={() => {
              destination.current = null
              open(position(bar.current!).page)
            }}
          >
            <ChevronLeft />
            <List />
            <span className="hidden sm:inline 2xl:hidden min-[1700px]:inline">Оглавление</span>
          </Button>
        </div>
        <div role="group" aria-label="Масштаб листов" className="flex items-center rounded-md border">
          <Button
            variant="ghost"
            size="icon"
            disabled={zoom <= 75}
            aria-label="Уменьшить листы"
            onClick={() => changeZoom(Math.max(75, zoom - 25))}
          >
            <Minus />
          </Button>
          <input
            type="range"
            min={75}
            max={200}
            step={5}
            value={zoom}
            aria-label="Масштаб листов в процентах"
            aria-valuetext={zoom + "%"}
            className="w-16 cursor-pointer accent-primary"
            onChange={(e) => changeZoom(Number(e.target.value))}
          />
          <Button
            variant="ghost"
            title="Вернуть масштаб 100%"
            aria-label={"Сбросить масштаб листов, сейчас " + zoom + "%"}
            className="w-14 px-1 tabular-nums"
            onClick={() => changeZoom(100)}
          >
            {zoom}%
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={zoom >= 200}
            aria-label="Увеличить листы"
            onClick={() => changeZoom(Math.min(200, zoom + 25))}
          >
            <Plus />
          </Button>
        </div>
        {back && (
          <Button variant="outline" size="sm" onClick={returnToPage}>
            <ArrowLeft />К стр. {back.page}
          </Button>
        )}
        <div className="flex min-w-0 flex-wrap gap-2 max-lg:w-full [&_button]:max-lg:grow [&_button]:max-sm:px-2 [&_button]:max-sm:text-xs">
          {actions}
        </div>
      </div>
      {intro}
      <div
        className={styles.pages}
        style={{ "--sheet-zoom": zoom / 100 } as React.CSSProperties}
        onClickCapture={(e) => {
          if (
            !e.metaKey &&
            !e.ctrlKey &&
            !e.shiftKey &&
            e.target instanceof Element &&
            e.target.closest('a[href^="#sheet-"]')
          ) {
            savePlace()
            CSS.highlights?.delete("album-match")
          }
        }}
      >
        {children}
      </div>
      <Dialog
        open={drawer}
        onOpenChange={(v) => {
          if (!v) open(null)
        }}
      >
        {current !== null && (
          <DialogContent
            closeLabel="Закрыть оглавление"
            showQuickTools={false}
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              const content = e.currentTarget as HTMLElement
              content.focus({ preventScroll: true })
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              const target = destination.current
                ? document.getElementById("sheet-" + destination.current)
                : trigger.current
              target?.focus({ preventScroll: true })
            }}
            className={
              styles.drawer +
              " inset-y-0 right-0 left-auto flex h-dvh w-full max-w-full translate-x-0 translate-y-0 flex-col gap-2 rounded-none bg-card p-4 sm:max-w-md"
            }
          >
            <DialogTitle className="pr-8">Оглавление</DialogTitle>
            <DialogDescription>
              Сейчас открыта страница {current} из {pages.length}.
            </DialogDescription>
            <ReaderSearch index={index} current={current} choose={choose} />
            <Button variant="outline" onClick={() => open(null)}>
              <ArrowLeft />
              Вернуться к чтению
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
