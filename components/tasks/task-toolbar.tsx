"use client"

import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { ScopeTab, TasksView } from "@/hooks/use-tasks-page"
import { TASK_PRIORITY_LABEL, TASK_PRIORITY_OPTIONS, TASK_STATUS_LABEL } from "@/lib/portal-data/tasks-ui"

interface TaskToolbarProps {
  scope: ScopeTab
  statusFilter: string
  priorityFilter: string
  search: string
  view: TasksView
  total: number
  onScope: (scope: ScopeTab) => void
  onStatus: (status: string) => void
  onPriority: (priority: string) => void
  onSearchChange: (value: string) => void
  onSearch: () => void
  onView: (view: TasksView) => void
  onCreate: () => void
}

const TABS: { id: ScopeTab; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "mine", label: "Мои" },
  { id: "created", label: "Поставленные" },
  { id: "watching", label: "Наблюдаю" },
  { id: "overdue", label: "Просроченные" },
  { id: "important", label: "Важные" },
]

export function TaskToolbar({
  scope,
  statusFilter,
  priorityFilter,
  search,
  view,
  total,
  onScope,
  onStatus,
  onPriority,
  onSearchChange,
  onSearch,
  onView,
  onCreate,
}: TaskToolbarProps) {
  return (
    <div className="sticky top-0 z-10 space-y-3 border-b bg-background/95 pb-3 backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border p-0.5">
          {(
            [
              ["board", "Доска"],
              ["list", "Список"],
              ["calendar", "Календарь"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={view === id ? "default" : "ghost"}
              onClick={() => onView(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {TABS.map((tab) => (
            <Button
              key={tab.id}
              type="button"
              size="sm"
              variant={scope === tab.id ? "secondary" : "ghost"}
              onClick={() => onScope(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Всего: {total}</span>
          <Button type="button" onClick={onCreate}>
            Новая задача
            <kbd className="ml-2 hidden rounded border px-1 text-[10px] sm:inline">n</kbd>
          </Button>
        </div>
      </div>
      <div className="grid gap-2 md:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-2.5 size-4 text-muted-foreground" />
          <Input
            id="tasks-search"
            className="pl-8"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSearch()
            }}
            placeholder="Поиск… /"
          />
        </div>
        <Select value={statusFilter} onValueChange={onStatus}>
          <SelectTrigger>
            <SelectValue placeholder="Статус" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все статусы</SelectItem>
            {Object.entries(TASK_STATUS_LABEL).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={onPriority}>
          <SelectTrigger>
            <SelectValue placeholder="Приоритет" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все приоритеты</SelectItem>
            {TASK_PRIORITY_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {TASK_PRIORITY_LABEL[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" variant="outline" onClick={onSearch}>
          Найти
        </Button>
      </div>
    </div>
  )
}
