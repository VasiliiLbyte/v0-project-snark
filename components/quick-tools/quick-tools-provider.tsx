"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"

export interface QuickToolsPosition {
  x: number
  y: number
}

interface QuickToolsPreferences {
  enabled: boolean
  position: QuickToolsPosition | null
}

const defaults: QuickToolsPreferences = { enabled: true, position: null }

function readPreferences(key: string): QuickToolsPreferences {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null") as QuickToolsPreferences | null
    const position = saved?.position
    return {
      enabled: saved?.enabled !== false,
      position: position && typeof position.x === "number" && typeof position.y === "number" &&
        position.x >= 0 && position.x <= 1 && position.y >= 0 && position.y <= 1 ? position : null,
    }
  } catch {
    return defaults
  }
}

interface QuickToolsContextValue {
  preferences: QuickToolsPreferences | null
  updatePreferences: (patch: Partial<QuickToolsPreferences>) => void
  activeDialog: string | undefined
  registerDialog: (id: string) => () => void
  feedbackTrigger: HTMLElement | null
  setFeedbackTrigger: (trigger: HTMLElement | null) => void
}

const QuickToolsContext = createContext<QuickToolsContextValue | null>(null)

export function useQuickTools() {
  return useContext(QuickToolsContext)
}

export function QuickToolsProvider({ userId, children }: { userId?: string; children: ReactNode }) {
  const key = userId ? `snark.quick-tools.${userId}` : null
  const [loaded, setLoaded] = useState<{ key: string; preferences: QuickToolsPreferences } | null>(null)
  const preferences = loaded?.key === key ? loaded.preferences : null
  const [dialogs, setDialogs] = useState<string[]>([])
  const [feedbackTrigger, setFeedbackTrigger] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!key) return
    const sync = () => setLoaded({ key, preferences: readPreferences(key) })
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) sync()
    }
    sync()
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [key])

  function updatePreferences(patch: Partial<QuickToolsPreferences>) {
    if (!key || !preferences) return
    const updated = { ...preferences, ...patch }
    setLoaded({ key, preferences: updated })
    try {
      window.localStorage.setItem(key, JSON.stringify(updated))
    } catch {
      // Settings still work for this visit if the browser blocks storage.
    }
  }

  const registerDialog = useCallback((id: string) => {
    setDialogs((current) => [...current, id])
    return () => setDialogs((current) => current.filter((entry) => entry !== id))
  }, [])

  return (
    <QuickToolsContext.Provider value={{
      preferences,
      updatePreferences,
      activeDialog: dialogs.at(-1),
      registerDialog,
      feedbackTrigger,
      setFeedbackTrigger,
    }}>
      {children}
    </QuickToolsContext.Provider>
  )
}
