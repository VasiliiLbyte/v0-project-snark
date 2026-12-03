"use client"

import { useEffect, useState } from "react"
import { Clock3 } from "lucide-react"

const formatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit",
})

export function DashboardClock() {
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      const date = new Date()
      setNow(date)
      timer = setTimeout(tick, 60_000 - date.getTime() % 60_000)
    }
    tick()
    return () => clearTimeout(timer)
  }, [])

  return (
    <time dateTime={now?.toISOString()} className="inline-flex items-center gap-2 text-sm font-medium tabular-nums text-foreground/80 sm:text-base">
      <Clock3 aria-hidden="true" className="size-4" />
      {now ? formatter.format(now) : "—"} МСК
    </time>
  )
}
