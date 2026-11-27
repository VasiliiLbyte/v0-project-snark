"use client"

import { useId } from "react"
import { useQuickTools } from "@/components/quick-tools/quick-tools-provider"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

export function QuickToolsPreference() {
  const tools = useQuickTools()
  const id = useId()
  const descriptionId = `${id}-description`
  if (!tools?.preferences) return null

  return (
    <div className="flex items-center justify-between gap-4 border-t pt-4">
      <div className="space-y-1">
        <Label htmlFor={id}>Показывать кнопку быстрых инструментов</Label>
        <p id={descriptionId} className="text-sm text-muted-foreground">Настройка действует в этом браузере.</p>
      </div>
      <Switch id={id} aria-describedby={descriptionId} checked={tools.preferences.enabled}
        onCheckedChange={(enabled) => tools.updatePreferences({ enabled })} />
    </div>
  )
}
