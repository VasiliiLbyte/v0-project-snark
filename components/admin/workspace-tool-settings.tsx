"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { USER_ROLE_LABELS } from "@/lib/auth/roles"
import { WORKSPACE_TOOL_IDS, WORKSPACE_TOOLS, type WorkspaceToolRoleSetting } from "@/lib/workspace/tools"

export function WorkspaceToolSettings({ initialSettings }: { initialSettings: WorkspaceToolRoleSetting[] }) {
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  async function save(setting: WorkspaceToolRoleSetting, enabled: boolean) {
    setSaving(true)
    setError("")
    setMessage("")
    try {
      const response = await fetch("/api/admin/workspace-tools", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...setting, enabled }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(body?.error ?? "Не удалось сохранить доступ к инструменту")
        return
      }
      setSettings((current) => current.map((row) => row.toolId === setting.toolId && row.role === setting.role
        ? { ...row, enabled }
        : row))
      setMessage("Доступ сохранён")
    } catch {
      setError("Не удалось связаться с порталом. Попробуйте ещё раз.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {WORKSPACE_TOOL_IDS.map((toolId) => (
        <Card key={toolId} className="gap-3 p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-card-foreground">{WORKSPACE_TOOLS[toolId].title}</h2>
          <ul className="divide-y rounded-lg border px-3">
            {settings.filter((setting) => setting.toolId === toolId).map((setting) => (
              <li key={setting.role} className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm">
                <span>{USER_ROLE_LABELS[setting.role]}</span>
                {setting.role === "admin" ? <Badge variant="outline">Всегда доступен</Badge> : (
                  <Switch aria-label={`Доступ к инструменту «${WORKSPACE_TOOLS[toolId].title}» для роли «${USER_ROLE_LABELS[setting.role]}»`}
                    checked={setting.enabled} disabled={saving} onCheckedChange={(enabled) => void save(setting, enabled)} />
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p role="status" className="text-sm text-muted-foreground">{message}</p>
    </div>
  )
}
