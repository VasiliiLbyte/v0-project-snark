"use client"

import { useState } from "react"
import { designTaskDateLabel } from "@/components/design-tasks/design-task-card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { DesignTaskPerson } from "@/types/design-tasks"

export function DesignTaskAssigneeField({ id, people, disabled }: { id: string; people: DesignTaskPerson[]; disabled: boolean }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <Label htmlFor={id}>Конструктор</Label>
      <Select name="assigneeId" required disabled={disabled}>
        <SelectTrigger id={id} className="w-full min-w-0 *:data-[slot=select-value]:line-clamp-none *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate">
          <SelectValue placeholder="Выберите конструктора" />
        </SelectTrigger>
        <SelectContent className="max-w-[calc(100vw-2rem)]">
          {people.map(({ id, name, department }) => (
            <SelectItem key={id} value={id} className="whitespace-normal wrap-anywhere">{name}{department ? ` · ${department}` : ""}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function DesignTaskFilesField({ id, label, files, onChange }: {
  id: string; label: string; files: File[]; onChange: (files: File[]) => void;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <Label id={`${id}-label`} htmlFor={id}>{label}</Label>
      <div className="min-w-0">
        <input id={id} type="file" multiple className="peer sr-only" aria-labelledby={`${id}-label`} aria-describedby={`${id}-limit`}
          onChange={(event) => onChange(Array.from(event.target.files ?? []))} />
        <label htmlFor={id} className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-input bg-card px-3 text-sm font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:cursor-default peer-disabled:opacity-50">
          Выбрать файлы
        </label>
      </div>
      <p id={`${id}-limit`} className="text-xs text-muted-foreground">До 20 файлов. До 50 МБ на файл.</p>
      {files.length > 0 && <ul className="space-y-1 text-sm" aria-label="Выбранные файлы">
        {files.map((file, index) => <li key={`${index}-${file.name}`} className="wrap-anywhere">{file.name}</li>)}
      </ul>}
    </div>
  )
}

export function DesignTaskDateField() {
  const [value, setValue] = useState("")
  return (
    <div className="grid gap-2">
      <Label htmlFor="design-task-due">Желаемая дата готовности</Label>
      <div className="relative min-w-0">
        <Input id="design-task-due" name="dueDate" type="date" lang="ru" value={value}
          className="peer text-transparent focus:text-foreground [&::-webkit-calendar-picker-indicator]:opacity-100"
          onChange={(event) => setValue(event.target.value)} />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm peer-focus:hidden">
          {value ? designTaskDateLabel(value) : <span className="text-muted-foreground">ДД.ММ.ГГГГ</span>}
        </span>
      </div>
    </div>
  )
}
