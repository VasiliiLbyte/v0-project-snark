"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { PortalTask } from "@/types/portal"

interface TaskCalendarViewProps {
  tasks: PortalTask[]
  onOpen: (taskId: string) => void
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function daysInMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
}

export function TaskCalendarView({ tasks, onOpen }: TaskCalendarViewProps) {
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()))
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const firstDow = (startOfMonth(cursor).getDay() + 6) % 7
  const totalDays = daysInMonth(cursor)

  const byDay = useMemo(() => {
    const map = new Map<string, PortalTask[]>()
    for (const task of tasks) {
      if (!task.dueDate) continue
      const key = task.dueDate.slice(0, 10)
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    return map
  }, [tasks])

  const label = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" }).format(cursor)

  const cells: Array<{ day: number | null; key: string }> = []
  for (let i = 0; i < firstDow; i += 1) cells.push({ day: null, key: `pad-${i}` })
  for (let day = 1; day <= totalDays; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    cells.push({ day, key })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setCursor(new Date(year, month - 1, 1))}
        >
          Назад
        </Button>
        <h2 className="text-sm font-semibold capitalize">{label}</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setCursor(new Date(year, month + 1, 1))}
        >
          Вперёд
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
          <div key={d} className="p-1 font-medium">
            {d}
          </div>
        ))}
        {cells.map((cell) => {
          const items = cell.day ? byDay.get(cell.key) ?? [] : []
          return (
            <div
              key={cell.key}
              className={cn(
                "min-h-[88px] rounded-md border p-1 text-left",
                !cell.day && "bg-muted/20",
                items.length > 0 && "border-primary/30"
              )}
            >
              {cell.day ? <div className="mb-1 text-[11px] font-medium">{cell.day}</div> : null}
              <div className="space-y-1">
                {items.slice(0, 3).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className="line-clamp-1 w-full rounded bg-primary/10 px-1 py-0.5 text-[10px] hover:bg-primary/20"
                    onClick={() => onOpen(task.id)}
                  >
                    {task.title}
                  </button>
                ))}
                {items.length > 3 ? (
                  <div className="text-[10px] text-muted-foreground">+{items.length - 3}</div>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
