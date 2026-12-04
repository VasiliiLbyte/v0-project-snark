"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { useAuth } from "@/hooks/use-auth"
import { activityLabel, type ActivitySnapshot } from "@/lib/portal-data/activity"

const Subscribe = createContext<(id: string) => () => void>(() => () => {})
const Snapshot = createContext<ActivitySnapshot | null>(null)

export function PortalActivity({ children }: { children: ReactNode }) {
  const { user, refresh } = useAuth()
  const userId = user?.id
  const [snapshot, setSnapshot] = useState<ActivitySnapshot | null>(null)
  const [ids, setIds] = useState<string[]>([])
  const pending = useRef(true)
  const subscribe = useCallback((id: string) => {
    setIds(current => [...current, id])
    return () => setIds(current => {
      const index = current.indexOf(id)
      return index < 0 ? current : [...current.slice(0, index), ...current.slice(index + 1)]
    })
  }, [])

  useEffect(() => {
    if (!userId) {
      setSnapshot(null)
      pending.current = true
      return
    }
    const visibleIds = [...new Set(ids)]
    const controller = new AbortController()
    let busy = false
    let lastReport = 0

    async function sync() {
      if (busy || document.hidden || (!pending.current && !visibleIds.length)) return
      busy = true
      const active = pending.current
      pending.current = false
      if (active) lastReport = Date.now()
      const seen: Record<string, number> = {}
      let now = 0
      try {
        for (let start = 0; start < Math.max(1, visibleIds.length); start += 100) {
          const send = () => fetch("/api/users/activity", {
            method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ active: active && start === 0, ids: visibleIds.slice(start, start + 100) }),
          })
          let response = await send()
          if (response.status === 401 && active && await refresh()) response = await send()
          if (!response.ok) throw new Error("Activity unavailable")
          const data = await response.json() as ActivitySnapshot
          now = data.now
          Object.assign(seen, data.seen)
        }
        if (!controller.signal.aborted) setSnapshot({ now, seen })
      } catch {
        if (!controller.signal.aborted) {
          pending.current ||= active
          setSnapshot(null)
        }
      } finally {
        busy = false
      }
    }

    function mark() {
      if (document.hidden) return
      pending.current = true
      if (Date.now() - lastReport >= 30_000) void sync()
    }
    function resume() {
      if (document.hidden) return
      pending.current = true
      void sync()
    }
    const events = ["pointerdown", "keydown", "wheel", "touchmove", "input"]
    for (const event of events) document.addEventListener(event, mark, { capture: true, passive: true })
    document.addEventListener("visibilitychange", resume)
    window.addEventListener("focus", resume)
    pending.current = true
    const initial = window.setTimeout(sync, 0)
    const timer = window.setInterval(sync, 30_000)
    return () => {
      controller.abort()
      window.clearTimeout(initial)
      window.clearInterval(timer)
      for (const event of events) document.removeEventListener(event, mark, true)
      document.removeEventListener("visibilitychange", resume)
      window.removeEventListener("focus", resume)
    }
  }, [ids, userId, refresh])

  return <Subscribe.Provider value={subscribe}><Snapshot.Provider value={snapshot}>{children}</Snapshot.Provider></Subscribe.Provider>
}

export function LastSeen({ userId }: { userId: string }) {
  const subscribe = useContext(Subscribe)
  const snapshot = useContext(Snapshot)
  useEffect(() => subscribe(userId), [subscribe, userId])
  const seen = snapshot?.seen[userId]
  if (!snapshot || !seen) return null
  const { online, title, text } = activityLabel(seen, snapshot.now)
  return (
    <time dateTime={new Date(seen).toISOString()} title={title}
      className={`mt-1 flex items-center gap-1.5 text-xs leading-5 ${online ? "font-medium text-emerald-800" : "text-foreground/75"}`}>
      {online && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-emerald-600" />}
      {text}
    </time>
  )
}
