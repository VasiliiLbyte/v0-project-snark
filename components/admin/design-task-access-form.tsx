"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { designTaskErrorMessage, requestDesignTask } from "@/lib/design-tasks/client"
import { DESIGN_TASKS_TITLE, type DesignTaskPerson, type DesignTaskSettings } from "@/types/design-tasks"
import type { AdminDepartmentItem } from "@/types/portal"

function toggle(ids: string[], id: string, checked: boolean): string[] {
  return checked ? [...new Set([...ids, id])] : ids.filter((value) => value !== id)
}

export function DesignTaskAccessForm({ initialSettings, people, departments }: {
  initialSettings: DesignTaskSettings
  people: DesignTaskPerson[]
  departments: Pick<AdminDepartmentItem, "id" | "name" | "parentName">[]
}) {
  const [authorIds, setAuthorIds] = useState(() => initialSettings.authorIds.filter((id) => people.some((person) => person.id === id)))
  const [departmentIds, setDepartmentIds] = useState(() => initialSettings.departmentIds.filter((id) => departments.some((department) => department.id === id)))
  const [search, setSearch] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")
  const query = search.trim().toLocaleLowerCase("ru")
  const authors = people.filter(({ id, name }) => authorIds.includes(id) || name.toLocaleLowerCase("ru").includes(query))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setSaved(false)
    setError("")
    try {
      await requestDesignTask("/api/admin/design-tasks", "PUT", { authorIds, departmentIds })
      setSaved(true)
    } catch (error) {
      setError(designTaskErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="gap-3 p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{DESIGN_TASKS_TITLE}</h2>
      <form className="space-y-4" onSubmit={(event) => void save(event)}>
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <fieldset className="min-w-0 space-y-2" disabled={saving}>
            <legend className="pb-2 text-sm font-medium">Постановщики</legend>
            <Input type="search" aria-label="Поиск постановщика" placeholder="Поиск по ФИО" value={search} onChange={(event) => setSearch(event.target.value)} />
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
              {authors.map(({ id, name, department }) => (
                <label key={id} className="flex min-h-8 items-center gap-2 rounded-sm px-2 py-1 text-sm hover:bg-muted">
                  <Checkbox checked={authorIds.includes(id)} onCheckedChange={(checked) => { setAuthorIds((ids) => toggle(ids, id, checked === true)); setSaved(false) }} />
                  <span className="min-w-0 wrap-anywhere">{name}{department && <span className="text-muted-foreground"> · {department}</span>}</span>
                </label>
              ))}
              {authors.length === 0 && <p className="text-sm text-muted-foreground">Сотрудники не найдены.</p>}
            </div>
          </fieldset>
          <fieldset className="min-w-0" disabled={saving}>
            <legend className="pb-2 text-sm font-medium">Подразделения конструкторов</legend>
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
              {departments.map(({ id, name, parentName }) => (
                <label key={id} className="flex min-h-8 items-center gap-2 rounded-sm px-2 py-1 text-sm hover:bg-muted">
                  <Checkbox checked={departmentIds.includes(id)} onCheckedChange={(checked) => { setDepartmentIds((ids) => toggle(ids, id, checked === true)); setSaved(false) }} />
                  <span className="min-w-0 wrap-anywhere">{name}{parentName && <span className="text-muted-foreground"> · {parentName}</span>}</span>
                </label>
              ))}
              {departments.length === 0 && <p className="text-sm text-muted-foreground">Подразделения ещё не добавлены.</p>}
            </div>
          </fieldset>
        </div>
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <Button type="submit" disabled={saving}>{saving ? "Сохраняем…" : "Сохранить доступ"}</Button>
          {saved && <span role="status" className="text-sm text-muted-foreground">Доступ сохранён</span>}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
    </Card>
  )
}
