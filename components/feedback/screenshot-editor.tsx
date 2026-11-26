"use client"

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Point = { x: number; y: number }
type Tool = "pen" | "rect" | "arrow" | "text"
type Mark =
  | { tool: "pen"; points: Point[] }
  | { tool: "rect" | "arrow"; from: Point; to: Point }
  | { tool: "text"; at: Point; text: string }

const tools: { value: Tool; label: string }[] = [
  { value: "pen", label: "Карандаш" }, { value: "rect", label: "Рамка" },
  { value: "arrow", label: "Стрелка" }, { value: "text", label: "Подпись" },
]

function drawMark(ctx: CanvasRenderingContext2D, mark: Mark, scale: number) {
  if (mark.tool === "pen") {
    ctx.beginPath()
    ctx.moveTo(mark.points[0].x, mark.points[0].y)
    for (const { x, y } of mark.points) ctx.lineTo(x, y)
    ctx.stroke()
  } else if (mark.tool === "text") {
    ctx.font = `bold ${16 * scale}px sans-serif`
    ctx.fillText(mark.text, mark.at.x, mark.at.y)
  } else {
    const { from, to } = mark
    if (mark.tool === "rect") {
      ctx.strokeRect(from.x, from.y, to.x - from.x, to.y - from.y)
      return
    }
    const angle = Math.atan2(to.y - from.y, to.x - from.x)
    const length = 13 * scale
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    for (const offset of [-Math.PI / 6, Math.PI / 6]) {
      ctx.moveTo(to.x, to.y)
      ctx.lineTo(to.x - length * Math.cos(angle + offset), to.y - length * Math.sin(angle + offset))
    }
    ctx.stroke()
  }
}

export function ScreenshotEditor({ source, canvasRef }: {
  source: HTMLCanvasElement; canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const [tool, setTool] = useState<Tool>("pen")
  const [marks, setMarks] = useState<Mark[]>([])
  const [label, setLabel] = useState("")
  const draft = useRef<Mark | null>(null)

  function redraw(items: Mark[]) {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const scale = canvas.width / (canvas.getBoundingClientRect().width || canvas.width)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(source, 0, 0)
    ctx.strokeStyle = "#e02020"
    ctx.fillStyle = "#e02020"
    ctx.lineWidth = 3 * scale
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    for (const item of items) drawMark(ctx, item, scale)
  }

  useEffect(() => {
    redraw(marks)
  })

  function point(event: PointerEvent<HTMLCanvasElement>): Point {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(canvas.width, (event.clientX - rect.left) * canvas.width / rect.width)),
      y: Math.max(0, Math.min(canvas.height, (event.clientY - rect.top) * canvas.height / rect.height)),
    }
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0) return
    const from = point(event)
    if (tool === "text") {
      if (label.trim()) setMarks((items) => [...items, { tool, at: from, text: label.trim() }])
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    draft.current = tool === "pen" ? { tool, points: [from] } : { tool, from, to: from }
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const current = draft.current
    if (!event.isPrimary || !current || current.tool === "text") return
    if (current.tool === "pen") current.points.push(point(event))
    else current.to = point(event)
    redraw([...marks, current])
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || !draft.current) return
    move(event)
    const mark = draft.current
    draft.current = null
    setMarks((items) => [...items, mark])
  }

  return (
    <div className="space-y-2">
      <div role="group" aria-label="Пометки на снимке" className="flex flex-wrap gap-1.5">
        {tools.map(({ value, label: name }) => (
          <Button key={value} type="button" size="sm" variant={tool === value ? "secondary" : "outline"}
            aria-pressed={tool === value} onClick={() => setTool(value)}>{name}</Button>
        ))}
        <Button type="button" size="sm" variant="ghost" disabled={!marks.length}
          onClick={() => setMarks((items) => items.slice(0, -1))}>Отменить пометку</Button>
      </div>
      {tool === "text" && (
        <div className="space-y-1">
          <Label htmlFor="feedback-screenshot-label">Текст подписи</Label>
          <Input id="feedback-screenshot-label" maxLength={120} value={label}
            placeholder="Введите текст и укажите место на снимке" onChange={(event) => setLabel(event.target.value)} />
        </div>
      )}
      <canvas ref={canvasRef} width={source.width} height={source.height} aria-label="Снимок экрана с пометками"
        className="block w-full touch-none rounded-md border"
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={() => {
          draft.current = null
          redraw(marks)
        }} />
    </div>
  )
}
