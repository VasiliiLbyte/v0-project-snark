"use client"

import Image from "next/image"
import { MessageSquarePlus } from "lucide-react"
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { BRAND_LOGO_SRC } from "@/components/brand-logo"
import type { QuickToolsPosition } from "@/components/quick-tools/quick-tools-provider"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const launcherSize = 48
const inset = 16
const initialBottomGap = 40
const dragThreshold = 6

function readBounds(mobileInHeader: boolean) {
  const viewport = window.visualViewport
  const width = viewport?.width ?? document.documentElement.clientWidth
  const height = viewport?.height ?? document.documentElement.clientHeight
  const marginX = Math.max(0, Math.min(inset, (width - launcherSize) / 2))
  const marginY = Math.max(0, Math.min(inset, (height - launcherSize) / 2))
  return {
    inHeader: mobileInHeader && window.matchMedia("(max-width: 639px)").matches,
    left: (viewport?.offsetLeft ?? 0) + marginX,
    top: (viewport?.offsetTop ?? 0) + marginY,
    width: Math.max(0, width - launcherSize - 2 * marginX),
    height: Math.max(0, height - launcherSize - 2 * marginY),
  }
}

type Bounds = ReturnType<typeof readBounds>

function pixels(position: QuickToolsPosition | null, bounds: Bounds) {
  if (!position && bounds.inHeader) {
    return { x: bounds.left + bounds.width, y: bounds.top + Math.min(32, bounds.height) }
  }
  return {
    x: bounds.left + (position?.x ?? 0) * bounds.width,
    y: bounds.top + (position ? position.y * bounds.height : Math.max(0, bounds.height - initialBottomGap)),
  }
}

function relative(x: number, y: number, bounds: Bounds): QuickToolsPosition {
  return {
    x: Math.min(1, Math.max(0, (x - bounds.left) / (bounds.width || 1))),
    y: Math.min(1, Math.max(0, (y - bounds.top) / (bounds.height || 1))),
  }
}

interface LauncherProps {
  inDialog: boolean
  mobileInHeader?: boolean
  position: QuickToolsPosition | null
  onMove: (position: QuickToolsPosition) => void
  feedbackOpen: boolean
  onFeedback: (trigger: HTMLElement) => void
}

interface Drag {
  pointerId: number
  startX: number
  startY: number
  position: QuickToolsPosition
}

const keyOffsets: Record<string, QuickToolsPosition> = {
  ArrowLeft: { x: -inset, y: 0 },
  ArrowRight: { x: inset, y: 0 },
  ArrowUp: { x: 0, y: -inset },
  ArrowDown: { x: 0, y: inset },
}

export function QuickToolsLauncher({ inDialog, mobileInHeader = false, position, onMove, feedbackOpen, onFeedback }: LauncherProps) {
  const [bounds, setBounds] = useState<Bounds | null>(null)
  const [preview, setPreview] = useState<QuickToolsPosition | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const openingFeedback = useRef(false)
  const instructions = useId()
  const supportsTopLayer = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function"
  const inline = inDialog && !supportsTopLayer

  useLayoutEffect(() => {
    if (inline) return
    const viewport = window.visualViewport
    const update = () => setBounds(readBounds(mobileInHeader))
    update()
    window.addEventListener("resize", update)
    viewport?.addEventListener("resize", update)
    viewport?.addEventListener("scroll", update)
    return () => {
      window.removeEventListener("resize", update)
      viewport?.removeEventListener("resize", update)
      viewport?.removeEventListener("scroll", update)
    }
  }, [inline, mobileInHeader])

  useLayoutEffect(() => {
    if (!layer || !supportsTopLayer || feedbackOpen) return
    // Keep the launcher inside the modal focus scope while drawing it above the modal.
    layer.showPopover()
    return () => {
      if (layer.matches(":popover-open")) layer.hidePopover()
    }
  }, [layer, supportsTopLayer, feedbackOpen])

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!bounds || !event.isPrimary || event.button !== 0) return
    dragged.current = false
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      position: pixels(position, bounds),
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!bounds || !current || current.pointerId !== event.pointerId) return
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    if (!dragged.current && Math.hypot(dx, dy) < dragThreshold) return

    dragged.current = true
    setMenuOpen(false)
    const next = relative(current.position.x + dx, current.position.y + dy, bounds)
    if (event.type === "pointerup") onMove(next)
    else setPreview(next)
  }

  function cancelDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.pointerId !== event.pointerId) return
    drag.current = null
    setPreview(null)
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const offset = keyOffsets[event.key]
    if (!bounds || !offset || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const current = pixels(position, bounds)
    onMove(relative(current.x + offset.x, current.y + offset.y, bounds))
  }

  const point = bounds && pixels(preview ?? position, bounds)

  return (
    <div
      ref={setLayer}
      popover={supportsTopLayer ? "manual" : undefined}
      data-feedback-private
      className={cn(
        "pointer-events-none border-0 bg-transparent p-0 backdrop:pointer-events-none backdrop:bg-transparent",
        inline ? "relative self-start justify-self-start" : "fixed inset-0 z-[70] m-0 size-full max-h-none max-w-none overflow-visible",
        feedbackOpen && "hidden",
      )}
    >
      <Popover open={menuOpen} onOpenChange={(open) => {
        if (open) openingFeedback.current = false
        setMenuOpen(open)
      }}>
        <PopoverTrigger asChild>
          <button
            ref={launcher}
            type="button"
            aria-label="Быстрые инструменты"
            aria-describedby={inline ? undefined : instructions}
            title="Быстрые инструменты"
            className={cn(
              "pointer-events-auto flex size-12 shrink-0 select-none items-center justify-center rounded-lg border border-border bg-white text-primary shadow-md hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              !inline && "absolute touch-none cursor-grab active:cursor-grabbing",
            )}
            style={point ? { left: point.x, top: point.y } : undefined}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={(event) => { moveDrag(event); cancelDrag(event) }}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={cancelDrag}
            onClickCapture={(event) => {
              if (!dragged.current || event.detail === 0) return
              dragged.current = false
              event.preventDefault()
              event.stopPropagation()
            }}
            onKeyDown={moveWithKeyboard}
          >
            <Image src={BRAND_LOGO_SRC} width={32} height={32} alt="" draggable={false} className="pointer-events-none" />
          </button>
        </PopoverTrigger>
        {!inline && <span id={instructions} className="sr-only">Перетащите кнопку или используйте стрелки для перемещения.</span>}
        {layer && menuOpen && !feedbackOpen && <PopoverContent
          container={layer}
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={8}
          aria-label="Быстрые инструменты"
          className="pointer-events-auto w-64 max-w-[calc(100vw-1rem)] p-1.5"
          onCloseAutoFocus={(event) => { if (openingFeedback.current) event.preventDefault() }}
        >
          <Button variant="ghost" className="h-auto w-full justify-start whitespace-normal p-2 text-left" onClick={() => {
            if (!launcher.current) return
            openingFeedback.current = true
            setMenuOpen(false)
            onFeedback(launcher.current)
          }}>
            <MessageSquarePlus className="size-5 shrink-0" aria-hidden="true" />
            Замечания и предложения
          </Button>
        </PopoverContent>}
      </Popover>
    </div>
  )
}
