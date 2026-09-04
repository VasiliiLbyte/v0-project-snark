"use client"

import { useEffect, useMemo, useState } from "react"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { sortableKeyboardCoordinates, arrayMove } from "@dnd-kit/sortable"
import { KanbanCard } from "@/components/tasks/kanban-card"
import { KanbanColumn } from "@/components/tasks/kanban-column"
import { toast } from "@/hooks/use-toast"
import { TASK_STATUS_OPTIONS } from "@/lib/portal-data/tasks-ui"
import type { PortalTask, TaskStatus } from "@/types/portal"

interface TaskKanbanBoardProps {
  tasks: PortalTask[]
  selectedIds: Set<string>
  onOpen: (taskId: string) => void
  onToggleSelect: (taskId: string) => void
  onQuickCreate: (status: TaskStatus, title: string) => Promise<void>
  onReordered: () => void
}

function groupByStatus(tasks: PortalTask[]): Record<TaskStatus, PortalTask[]> {
  const map = Object.fromEntries(TASK_STATUS_OPTIONS.map((status) => [status, [] as PortalTask[]])) as Record<
    TaskStatus,
    PortalTask[]
  >
  for (const task of [...tasks].sort((a, b) => (a.boardOrder ?? 0) - (b.boardOrder ?? 0))) {
    map[task.status]?.push(task)
  }
  return map
}

export function TaskKanbanBoard({
  tasks,
  selectedIds,
  onOpen,
  onToggleSelect,
  onQuickCreate,
  onReordered,
}: TaskKanbanBoardProps) {
  const [columns, setColumns] = useState(() => groupByStatus(tasks))
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  useEffect(() => {
    setColumns(groupByStatus(tasks))
  }, [tasks])

  const activeTask = useMemo(() => {
    if (!activeId) return null
    return TASK_STATUS_OPTIONS.flatMap((status) => columns[status]).find((task) => task.id === activeId) ?? null
  }, [activeId, columns])

  const findContainer = (id: string): TaskStatus | null => {
    if (id.startsWith("column:")) return id.replace("column:", "") as TaskStatus
    for (const status of TASK_STATUS_OPTIONS) {
      if (columns[status].some((task) => task.id === id)) return status
    }
    return null
  }

  const persist = async (next: Record<TaskStatus, PortalTask[]>) => {
    const items = TASK_STATUS_OPTIONS.flatMap((status) =>
      next[status].map((task, index) => ({
        id: task.id,
        status,
        boardOrder: index,
      }))
    )
    const response = await fetch("/api/tasks/reorder", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items }),
    })
    if (!response.ok) {
      setColumns(groupByStatus(tasks))
      toast({ variant: "destructive", title: "Не удалось переместить задачу" })
      return
    }
    onReordered()
  }

  const onDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }

  const onDragOver = (event: DragOverEvent) => {
    const { active, over } = event
    if (!over) return
    const activeContainer = findContainer(String(active.id))
    const overContainer = findContainer(String(over.id))
    if (!activeContainer || !overContainer || activeContainer === overContainer) return

    setColumns((prev) => {
      const activeItems = [...prev[activeContainer]]
      const overItems = [...prev[overContainer]]
      const activeIndex = activeItems.findIndex((task) => task.id === active.id)
      if (activeIndex < 0) return prev
      const [moved] = activeItems.splice(activeIndex, 1)
      const overIndex = over.id.toString().startsWith("column:")
        ? overItems.length
        : overItems.findIndex((task) => task.id === over.id)
      const insertAt = overIndex < 0 ? overItems.length : overIndex
      overItems.splice(insertAt, 0, { ...moved, status: overContainer })
      return { ...prev, [activeContainer]: activeItems, [overContainer]: overItems }
    })
  }

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    if (!over) return
    const activeContainer = findContainer(String(active.id))
    const overContainer = findContainer(String(over.id))
    if (!activeContainer || !overContainer) return

    setColumns((prev) => {
      let next = prev
      if (activeContainer === overContainer) {
        const items = [...prev[activeContainer]]
        const oldIndex = items.findIndex((task) => task.id === active.id)
        const newIndex = over.id.toString().startsWith("column:")
          ? items.length - 1
          : items.findIndex((task) => task.id === over.id)
        if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
          next = {
            ...prev,
            [activeContainer]: arrayMove(items, oldIndex, newIndex).map((task, index) => ({
              ...task,
              boardOrder: index,
              status: activeContainer,
            })),
          }
        }
      } else {
        next = {
          ...prev,
          [activeContainer]: prev[activeContainer].map((task, index) => ({ ...task, boardOrder: index })),
          [overContainer]: prev[overContainer].map((task, index) => ({
            ...task,
            boardOrder: index,
            status: overContainer,
          })),
        }
      }
      void persist(next)
      return next
    })
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
    >
      <div className="flex gap-3 overflow-x-auto pb-2">
        {TASK_STATUS_OPTIONS.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            items={columns[status]}
            selectedIds={selectedIds}
            onOpen={onOpen}
            onToggleSelect={onToggleSelect}
            onQuickCreate={onQuickCreate}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <div className="w-[260px] opacity-90">
            <KanbanCard task={activeTask} onOpen={() => undefined} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
