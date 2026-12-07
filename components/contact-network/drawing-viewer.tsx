import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react"
import { Minus, Plus, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Figure, Point, Remark } from "@/lib/contact-network/model"
import { Illustration } from "./illustration"
import { Pin } from "./sheet"

type XY = { x: number; y: number }
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const maxZoom = 6
const dragThreshold = 5
const center = (a: XY, b: XY = a) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: XY, b?: XY) => (b ? Math.hypot(a.x - b.x, a.y - b.y) : 0)
function relative(rect: DOMRect, p: XY) {
  return { x: clamp((p.x - rect.left) / rect.width), y: clamp((p.y - rect.top) / rect.height) }
}
function align(view: HTMLElement, image: HTMLElement, at: XY, screen: XY) {
  const rect = image.getBoundingClientRect()
  view.scrollLeft += rect.left + rect.width * at.x - screen.x
  view.scrollTop += rect.top + rect.height * at.y - screen.y
}

export function DrawingViewer({
  image,
  figure,
  notes,
  mark,
  onMark,
  selected,
}: {
  image: Figure
  figure: number
  notes: Remark[]
  mark: Point | null
  onMark: (p: Point | null) => void
  selected?: Point | null
}) {
  const view = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLButtonElement>(null)
  const pointers = useRef(new Map<number, XY>())
  const gesture = useRef<{ at: XY; start: XY; distance: number; zoom: number; moved: boolean } | null>(null)
  const pending = useRef<{ at: XY; screen: XY } | null>(null)
  const [zoom, setZoom] = useState(1)
  const scale = useRef(1)
  function resize(next: number, at: XY, screen: XY) {
    const value = Math.max(1, Math.min(maxZoom, next))
    if (value === scale.current && !pending.current) {
      align(view.current!, surface.current!, at, screen)
      return
    }
    pending.current = { at, screen }
    scale.current = value
    setZoom(value)
  }
  useLayoutEffect(() => {
    if (pending.current) align(view.current!, surface.current!, pending.current.at, pending.current.screen)
    pending.current = null
  }, [zoom])
  function step(next: number) {
    const box = view.current!.getBoundingClientRect()
    const screen = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    resize(next, mark ?? selected ?? relative(surface.current!.getBoundingClientRect(), screen), screen)
  }
  useEffect(() => {
    const el = view.current!
    function wheel(e: WheelEvent) {
      if (!e.deltaY || !surface.current) return
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1)
      const next = Math.max(1, Math.min(maxZoom, scale.current * Math.exp(-delta / 450)))
      if (next === scale.current) return
      e.preventDefault()
      const screen = { x: e.clientX, y: e.clientY }
      resize(next, relative(surface.current.getBoundingClientRect(), screen), screen)
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [])
  function begin(moved: boolean) {
    const [a, b] = pointers.current.values()
    if (!a) {
      gesture.current = null
      return
    }
    const start = center(a, b)
    gesture.current = {
      start,
      at: relative(surface.current!.getBoundingClientRect(), start),
      distance: distance(a, b),
      zoom: scale.current,
      moved,
    }
  }
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    begin(pointers.current.size > 1)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current
    if (!g || !pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const [a, b] = pointers.current.values()
    const screen = center(a, b)
    if (!g.moved && distance(g.start, screen) < dragThreshold) return
    g.moved = true
    resize(b && g.distance ? (g.zoom * distance(a, b)) / g.distance : g.zoom, g.at, screen)
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    if (!pointers.current.delete(e.pointerId)) return
    const g = gesture.current
    const screen = { x: e.clientX, y: e.clientY }
    if (e.type === "pointerup" && mark && g && !g.moved && distance(g.start, screen) < dragThreshold) {
      onMark({ figure, ...relative(e.currentTarget.getBoundingClientRect(), screen) })
    }
    begin(true)
  }
  function toggleMark() {
    if (mark) {
      onMark(null)
      return
    }
    const box = view.current!.getBoundingClientRect()
    onMark({
      figure,
      ...relative(surface.current!.getBoundingClientRect(), {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
      }),
    })
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Масштаб рисунка" className="flex items-center rounded-md border bg-card">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Уменьшить"
            disabled={zoom <= 1}
            onClick={() => step(zoom - 0.25)}
          >
            <Minus />
          </Button>
          <Button
            variant="ghost"
            title="Вернуть исходный масштаб"
            aria-label="Сбросить масштаб рисунка"
            onClick={() => step(1)}
          >
            <RotateCcw />
            {Math.round(zoom * 100)}%
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Увеличить"
            disabled={zoom >= maxZoom}
            onClick={() => step(zoom + 0.25)}
          >
            <Plus />
          </Button>
        </div>
        <Button onClick={toggleMark}>{mark ? "Убрать метку" : "Указать место"}</Button>
      </div>
      <p className="text-sm">
        Меняйте масштаб колесом мыши или двумя пальцами. Увеличенный рисунок можно перетаскивать.
      </p>
      {mark && (
        <p className="text-sm">
          Нажмите на рисунок, чтобы поставить метку. Для точной настройки используйте стрелки клавиатуры.
        </p>
      )}
      <div ref={view} className="min-w-0 max-h-[46vh] overflow-auto overscroll-contain rounded-lg border bg-white">
        <button
          ref={surface}
          type="button"
          aria-label={mark ? "Положение метки" : "Просмотр рисунка"}
          className={
            "relative mx-auto block touch-none select-none " +
            (mark ? "cursor-crosshair" : zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default")
          }
          style={{
            width: zoom * 100 + "%",
            maxWidth: `min(${850 * zoom}px, calc((46vh - 2px) * ${(zoom * image.width) / image.height}))`,
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
          onKeyDown={(e) => {
            const moves: Record<string, number[]> = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowUp: [0, -1],
              ArrowDown: [0, 1],
            }
            if (e.key === "+" || e.key === "-" || e.key === "0") {
              e.preventDefault()
              step(e.key === "0" ? 1 : zoom + (e.key === "+" ? 0.25 : -0.25))
              return
            }
            const delta = moves[e.key]
            if (!delta) return
            e.preventDefault()
            if (!mark) {
              view.current?.scrollBy(delta[0] * 40, delta[1] * 40)
              return
            }
            const next = { figure, x: clamp(mark.x + delta[0] / 100), y: clamp(mark.y + delta[1] / 100) }
            onMark(next)
            const rect = e.currentTarget.getBoundingClientRect(),
              box = view.current!.getBoundingClientRect()
            const x = rect.left + next.x * rect.width,
              y = rect.top + next.y * rect.height
            if (x < box.left || x > box.right || y < box.top || y > box.bottom)
              align(view.current!, e.currentTarget, next, { x: box.left + box.width / 2, y: box.top + box.height / 2 })
          }}
        >
          <Illustration image={image} />
          {notes.map((r) => r.point && <Pin key={r.id} point={r.point} />)}
          {mark ? <Pin point={mark} selected /> : selected && <Pin point={selected} selected />}
        </button>
      </div>
    </>
  )
}
