"use client"

import { TaskCalendarView } from "@/components/tasks/task-calendar-view"
import { TaskCreateDialog } from "@/components/tasks/task-create-dialog"
import { TaskDetailPanel } from "@/components/tasks/task-detail-panel"
import { TaskKanbanBoard } from "@/components/tasks/task-kanban-board"
import { TaskListView } from "@/components/tasks/task-list-view"
import { TaskToolbar } from "@/components/tasks/task-toolbar"
import { Button } from "@/components/ui/button"
import { useTasksPage } from "@/hooks/use-tasks-page"
import type { Employee, TasksListResponse, TaskStatus } from "@/types/portal"

interface TaskBoardShellProps {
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

export function TaskBoardShell(props: TaskBoardShellProps) {
  const page = useTasksPage(props)

  const patchStatus = async (taskId: string, status: TaskStatus) => {
    await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    })
    page.refresh()
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Задачи</h1>
        <p className="text-sm text-muted-foreground">Доска, список и календарь поручений</p>
      </div>

      <TaskToolbar
        scope={page.scope}
        statusFilter={page.statusFilter}
        priorityFilter={page.priorityFilter}
        search={page.search}
        view={page.view}
        total={page.total}
        onScope={(scope) => {
          page.setScope(scope)
          page.applyFilters({ scope })
        }}
        onStatus={(status) => {
          page.setStatusFilter(status)
          page.applyFilters({ status })
        }}
        onPriority={(priority) => {
          page.setPriorityFilter(priority)
          page.applyFilters({ priority })
        }}
        onSearchChange={page.setSearch}
        onSearch={() => page.applyFilters({ q: page.search })}
        onView={page.setView}
        onCreate={() => page.setCreateOpen(true)}
      />

      {page.selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2 text-sm">
          <span>Выбрано: {page.selectedIds.size}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void page.bulkPatch({ status: "in_progress" })}>
            В работу
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void page.bulkPatch({ status: "done" })}>
            Выполнить
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void page.bulkPatch({ priority: "high" })}>
            Высокий приоритет
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={page.clearSelection}>
            Сбросить
          </Button>
        </div>
      ) : null}

      {page.view === "board" ? (
        <TaskKanbanBoard
          tasks={page.tasks}
          selectedIds={page.selectedIds}
          onOpen={page.openTask}
          onToggleSelect={page.toggleSelect}
          onQuickCreate={page.quickCreate}
          onReordered={page.refresh}
        />
      ) : null}
      {page.view === "list" ? (
        <TaskListView
          tasks={page.tasks}
          focusIndex={page.focusIndex}
          selectedIds={page.selectedIds}
          onOpen={page.openTask}
          onToggleSelect={page.toggleSelect}
          onStatusChange={(taskId, status) => void patchStatus(taskId, status)}
        />
      ) : null}
      {page.view === "calendar" ? <TaskCalendarView tasks={page.tasks} onOpen={page.openTask} /> : null}

      <TaskCreateDialog
        open={page.createOpen}
        onOpenChange={page.setCreateOpen}
        employees={page.employees}
        applyDuePreset={page.applyDuePreset}
        onCreate={page.createTask}
      />

      <TaskDetailPanel
        taskId={page.activeTaskId}
        open={Boolean(page.activeTaskId)}
        onOpenChange={(open) => {
          if (!open) page.closeTask()
        }}
        employees={page.employees}
        currentUserId={page.currentUserId}
        onChanged={page.refresh}
      />
    </div>
  )
}
