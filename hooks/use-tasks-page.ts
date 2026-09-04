"use client"

import { useCallback, useEffect, useMemo, useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "@/hooks/use-toast"
import type { Employee, PortalTask, TaskPriority, TasksListResponse, TaskStatus } from "@/types/portal"

export type TasksView = "board" | "list" | "calendar"
export type ScopeTab = "all" | "mine" | "created" | "watching" | "overdue" | "important"

const VIEW_KEY = "snark.tasks.view"

interface UseTasksPageOptions {
  initial: TasksListResponse
  employees: Employee[]
  currentUserId: string
  initialFilters: {
    scope: string
    status: string
    priority: string
    q: string
  }
}

function applyDuePreset(preset: "today" | "tomorrow" | "week"): string {
  const date = new Date()
  if (preset === "tomorrow") date.setDate(date.getDate() + 1)
  if (preset === "week") date.setDate(date.getDate() + 7)
  return date.toISOString().slice(0, 10)
}

export function useTasksPage({ initial, employees, currentUserId, initialFilters }: UseTasksPageOptions) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [scope, setScope] = useState<ScopeTab>((initialFilters.scope as ScopeTab) || "all")
  const [statusFilter, setStatusFilter] = useState(initialFilters.status || "all")
  const [priorityFilter, setPriorityFilter] = useState(initialFilters.priority || "all")
  const [search, setSearch] = useState(initialFilters.q)
  const [view, setViewState] = useState<TasksView>("board")
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [activeTaskId, setActiveTaskId] = useState<string | null>(searchParams.get("task"))
  const [detail, setDetail] = useState<PortalTask | null>(null)
  const [focusIndex, setFocusIndex] = useState(0)

  useEffect(() => {
    const stored = window.localStorage.getItem(VIEW_KEY) as TasksView | null
    if (stored === "board" || stored === "list" || stored === "calendar") setViewState(stored)
    if (searchParams.get("create") === "1") setCreateOpen(true)
  }, [searchParams])

  useEffect(() => {
    setActiveTaskId(searchParams.get("task"))
  }, [searchParams])

  const setView = (next: TasksView) => {
    setViewState(next)
    window.localStorage.setItem(VIEW_KEY, next)
  }

  const tasks = useMemo(() => initial.items, [initial.items])

  const applyFilters = useCallback(
    (next: { scope?: ScopeTab; status?: string; priority?: string; q?: string; task?: string | null }) => {
      const params = new URLSearchParams()
      const nextScope = next.scope ?? scope
      const nextStatus = next.status ?? statusFilter
      const nextPriority = next.priority ?? priorityFilter
      const nextQ = next.q ?? search
      const nextTask = next.task === undefined ? activeTaskId : next.task
      if (nextScope && nextScope !== "all") params.set("scope", nextScope)
      if (nextStatus && nextStatus !== "all") params.set("status", nextStatus)
      if (nextPriority && nextPriority !== "all") params.set("priority", nextPriority)
      if (nextQ.trim()) params.set("q", nextQ.trim())
      if (nextTask) params.set("task", nextTask)
      const qs = params.toString()
      startTransition(() => router.push(qs ? `/tasks?${qs}` : "/tasks"))
    },
    [scope, statusFilter, priorityFilter, search, activeTaskId, router]
  )

  const openTask = useCallback(
    (taskId: string) => {
      setActiveTaskId(taskId)
      applyFilters({ task: taskId })
    },
    [applyFilters]
  )

  const closeTask = useCallback(() => {
    setActiveTaskId(null)
    setDetail(null)
    applyFilters({ task: null })
  }, [applyFilters])

  useEffect(() => {
    if (!activeTaskId) {
      setDetail(null)
      return
    }
    let cancelled = false
    void (async () => {
      const response = await fetch(`/api/tasks/${activeTaskId}`)
      if (!response.ok || cancelled) return
      const body = (await response.json()) as { item: PortalTask | null }
      if (!cancelled) setDetail(body.item)
    })()
    return () => {
      cancelled = true
    }
  }, [activeTaskId])

  const refresh = () => startTransition(() => router.refresh())

  const createTask = async (payload: {
    title: string
    description?: string
    priority?: TaskPriority
    dueDate?: string
    assigneeId?: string | null
    watcherIds?: string[]
    status?: TaskStatus
    file?: File | null
    openAfter?: boolean
  }) => {
    const response = await fetch("/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: payload.title.trim(),
        description: payload.description?.trim() || undefined,
        priority: payload.priority,
        dueDate: payload.dueDate || undefined,
        assigneeId: payload.assigneeId,
        watcherIds: payload.watcherIds?.length ? payload.watcherIds : undefined,
        status: payload.status,
      }),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toast({ variant: "destructive", title: "Ошибка", description: body.error ?? "Не удалось создать задачу" })
      throw new Error("create failed")
    }
    const body = (await response.json()) as { item: { id: string; title: string } }
    if (payload.file && body.item?.id) {
      const formData = new FormData()
      formData.append("file", payload.file)
      await fetch(`/api/tasks/${body.item.id}/attachments`, { method: "POST", body: formData })
    }
    toast({ title: "Задача создана", description: payload.title.trim() })
    setCreateOpen(false)
    refresh()
    if (payload.openAfter !== false && body.item?.id) openTask(body.item.id)
  }

  const quickCreate = async (status: TaskStatus, title: string) => {
    await createTask({ title, status, priority: "medium", openAfter: false })
  }

  const toggleSelect = (taskId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(taskId)) next.delete(taskId)
      else next.add(taskId)
      return next
    })
  }

  const clearSelection = () => setSelectedIds(new Set())

  const bulkPatch = async (patch: { status?: TaskStatus; priority?: TaskPriority; assigneeId?: string | null }) => {
    const ids = [...selectedIds]
    if (ids.length === 0) return
    const response = await fetch("/api/tasks/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids, patch }),
    })
    if (!response.ok) {
      toast({ variant: "destructive", title: "Массовое обновление не выполнено" })
      return
    }
    toast({ title: `Обновлено задач: ${ids.length}` })
    clearSelection()
    refresh()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable
      if (typing) return
      if (event.key === "n") {
        event.preventDefault()
        setCreateOpen(true)
      }
      if (event.key === "/") {
        event.preventDefault()
        document.getElementById("tasks-search")?.focus()
      }
      if (event.key === "j") setFocusIndex((index) => Math.min(index + 1, Math.max(tasks.length - 1, 0)))
      if (event.key === "k") setFocusIndex((index) => Math.max(index - 1, 0))
      if (event.key === "Enter" && tasks[focusIndex]) openTask(tasks[focusIndex].id)
      if (event.key === "e" && tasks[focusIndex]) {
        const task = tasks[focusIndex]
        const nextStatus: TaskStatus =
          task.status === "new" ? "in_progress" : task.status === "in_progress" ? "review" : "done"
        void fetch(`/api/tasks/${task.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }).then(() => startTransition(() => router.refresh()))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [tasks, focusIndex, openTask, router])

  return {
    employees,
    currentUserId,
    tasks,
    total: initial.total,
    pending,
    scope,
    setScope,
    statusFilter,
    setStatusFilter,
    priorityFilter,
    setPriorityFilter,
    search,
    setSearch,
    view,
    setView,
    createOpen,
    setCreateOpen,
    selectedIds,
    toggleSelect,
    clearSelection,
    bulkPatch,
    activeTaskId,
    detail,
    openTask,
    closeTask,
    applyFilters,
    createTask,
    quickCreate,
    refresh,
    applyDuePreset,
    focusIndex,
  }
}
