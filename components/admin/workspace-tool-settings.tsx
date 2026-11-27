"use client"

import { useState, type FormEvent } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { USER_ROLE_LABELS } from "@/lib/auth/roles"
import {
  WORKSPACE_TOOL_DEPARTMENT_SCOPES, WORKSPACE_TOOL_IDS, WORKSPACE_TOOLS,
  type WorkspaceToolDepartmentScope, type WorkspaceToolRoleSetting,
} from "@/lib/workspace/tools"
import type { AdminDepartmentItem } from "@/types/portal"

type Department = Pick<AdminDepartmentItem, "id" | "name" | "parentName">

const scopeLabels: Record<WorkspaceToolDepartmentScope, string> = {
  pilot: "Участники пилота",
  selected: "Выбранные подразделения",
  all: "Все подразделения",
}

function WorkspaceToolRoleForm({ setting, departments }: {
  setting: WorkspaceToolRoleSetting
  departments: Department[]
}) {
  const [enabled, setEnabled] = useState(setting.enabled)
  const [departmentScope, setDepartmentScope] = useState(setting.departmentScope)
  const [departmentIds, setDepartmentIds] = useState(() =>
    departments.filter(({ id }) => setting.departmentIds.includes(id)).map(({ id }) => id),
  )
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const selected = departmentScope === "selected"
  const idPrefix = `${setting.toolId}-${setting.role}`

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError("")
    setMessage("")
    try {
      const response = await fetch("/api/admin/workspace-tools", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...setting, enabled, departmentScope, departmentIds: selected ? departmentIds : [] }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(body?.error ?? "Не удалось сохранить доступ к инструменту")
        return
      }
      setMessage("Доступ сохранён")
    } catch {
      setError("Не удалось связаться с порталом. Попробуйте ещё раз.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} onChange={() => setMessage("")} className="space-y-4 px-3 py-3 text-sm">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <label htmlFor={`${idPrefix}-enabled`}>{USER_ROLE_LABELS[setting.role]}</label>
        <Switch id={`${idPrefix}-enabled`}
          aria-label={`Доступ к инструменту «${WORKSPACE_TOOLS[setting.toolId].title}» для роли «${USER_ROLE_LABELS[setting.role]}»`}
          checked={enabled} disabled={saving} onCheckedChange={setEnabled} />
      </div>
      <fieldset className="space-y-3" disabled={saving}>
        <legend className="pb-2 font-medium">Кому доступен инструмент</legend>
        <RadioGroup aria-label="Подразделения с доступом" name={`${idPrefix}-scope`} value={departmentScope}
          disabled={saving} onValueChange={(value: WorkspaceToolDepartmentScope) => setDepartmentScope(value)}>
          {WORKSPACE_TOOL_DEPARTMENT_SCOPES.map((scope) => (
            <label key={scope} className="flex min-h-7 items-center gap-2">
              <RadioGroupItem value={scope} />
              {scopeLabels[scope]}
            </label>
          ))}
        </RadioGroup>
        {selected && (
          departments.length === 0 ? <p className="text-muted-foreground">Подразделения ещё не добавлены.</p> : (
            <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
              {departments.map(({ id, name, parentName }) => (
                <label key={id} className="flex min-h-8 items-center gap-2 rounded-sm px-2 hover:bg-muted">
                  <Checkbox checked={departmentIds.includes(id)} disabled={saving} onCheckedChange={(checked) => {
                    setDepartmentIds((current) => checked === true ? [...current, id] : current.filter((value) => value !== id))
                    setMessage("")
                  }} />
                  <span>{name}{parentName && <span className="text-muted-foreground"> · {parentName}</span>}</span>
                </label>
              ))}
            </div>
          )
        )}
        {departmentScope === "all" && (
          <p className="text-muted-foreground">Доступ получат все руководители отдела, включая тех, у кого подразделение ещё не указано.</p>
        )}
        <p className="text-muted-foreground">Руководители с доступом могут работать со всеми замечаниями в общем реестре.</p>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving || (enabled && selected && departmentIds.length === 0)}>Сохранить</Button>
        <span role="status" className="text-muted-foreground">{message}</span>
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </form>
  )
}

export function WorkspaceToolSettings({ initialSettings, departments }: {
  initialSettings: WorkspaceToolRoleSetting[]
  departments: Department[]
}) {
  return (
    <div className="space-y-4">
      {WORKSPACE_TOOL_IDS.map((toolId) => (
        <Card key={toolId} className="gap-3 p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-card-foreground">{WORKSPACE_TOOLS[toolId].title}</h2>
          <ul className="divide-y rounded-lg border">
            {initialSettings.filter((setting) => setting.toolId === toolId).map((setting) => (
              <li key={setting.role}>
                {setting.role === "admin" ? (
                  <div className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span>{USER_ROLE_LABELS.admin}</span>
                    <Badge variant="outline">Всегда доступен</Badge>
                  </div>
                ) : <WorkspaceToolRoleForm setting={setting} departments={departments} />}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}
