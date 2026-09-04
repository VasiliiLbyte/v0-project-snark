"use client"

import { Suspense } from "react"
import { TaskBoardShell } from "@/components/tasks/task-board-shell"
import type { Employee, TasksListResponse } from "@/types/portal"

interface TasksPageContentProps {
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

export function TasksPageContent(props: TasksPageContentProps) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Загрузка задач…</div>}>
      <TaskBoardShell {...props} />
    </Suspense>
  )
}
