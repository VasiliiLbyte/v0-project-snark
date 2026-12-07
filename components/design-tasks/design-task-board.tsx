"use client"

import { useState, useTransition, type CSSProperties } from "react"
import { useRouter } from "next/navigation"
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react"
import { DesignTaskCard } from "@/components/design-tasks/design-task-card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/hooks/use-toast"
import { designTaskErrorMessage, DesignTaskRequestError, designTasksHref, requestDesignTask } from "@/lib/design-tasks/client"
import { cn } from "@/lib/utils"
import type { DesignTaskBoard as Board, DesignTaskSummary } from "@/types/design-tasks"

interface Lane {
  id: string
  name: string
  department: string | null
  canReorder: boolean
  tasks: DesignTaskSummary[]
}

function SortableTask({ task, index, count, disabled, onMove }: {
  task: DesignTaskSummary; index: number; count: number; disabled: boolean; onMove: (id: string, position: number) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled })
  const style: CSSProperties = { transform: CSS.Transform.toString(transform), transition }
  return (
    <li ref={setNodeRef} style={style} className={cn("relative min-w-0", isDragging && "z-10")}>
      <DesignTaskCard task={task} href={designTasksHref("queue", "team", 1, task.id)}>
        <div className="flex items-center justify-between gap-1 border-t pt-1">
          <Button type="button" variant="ghost" size="icon-sm" ref={setActivatorNodeRef} className="touch-none cursor-grab"
            {...attributes} {...listeners} aria-label={`Перетащить ${task.title}`} disabled={disabled}>
            <GripVertical aria-hidden="true" />
          </Button>
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Выше — ${task.title}`}
              onClick={() => onMove(task.id, index - 1)} disabled={disabled || index === 0}><ArrowUp aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ниже — ${task.title}`}
              onClick={() => onMove(task.id, index + 1)} disabled={disabled || index === count - 1}><ArrowDown aria-hidden="true" /></Button>
          </div>
        </div>
      </DesignTaskCard>
    </li>
  )
}

function TaskLane({ lane, hiddenOnMobile, version }: { lane: Lane; hiddenOnMobile: boolean; version: number }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [refreshing, refresh] = useTransition()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const disabled = saving || refreshing

  async function move(id: string, position: number) {
    const from = lane.tasks.findIndex((task) => task.id === id)
    if (disabled || from < 0 || from === position || position < 0 || position >= lane.tasks.length) return
    const reordered = arrayMove(lane.tasks, from, position)
    setSaving(true)
    try {
      await requestDesignTask("/api/design-tasks/move", "POST", {
        id, assigneeId: lane.id, beforeId: reordered[position + 1]?.id ?? null, queueVersion: version,
      })
      refresh(() => router.refresh())
    } catch (error) {
      toast({ variant: "destructive", title: designTaskErrorMessage(error) })
      if (error instanceof DesignTaskRequestError && error.status === 409) refresh(() => router.refresh())
    } finally {
      setSaving(false)
    }
  }

  function onDragEnd(event: DragEndEvent) {
    if (event.over) void move(String(event.active.id), lane.tasks.findIndex((task) => task.id === event.over?.id))
  }

  const content = lane.tasks.length ? <ul className="space-y-2" aria-label={`Очередь — ${lane.name}`}>
    {lane.tasks.map((task, index) => lane.canReorder ? (
      <SortableTask key={task.id} task={task} index={index} count={lane.tasks.length} disabled={disabled} onMove={(id, position) => void move(id, position)} />
    ) : <li key={task.id}><DesignTaskCard task={task} href={designTasksHref("queue", "team", 1, task.id)} /></li>)}
  </ul> : <p className="py-3 text-sm text-muted-foreground">Очередь пуста.</p>

  return (
    <section aria-label={lane.name} className={cn("w-full min-w-0 shrink-0 space-y-3 rounded-lg border bg-muted/60 p-3 sm:w-72", hiddenOnMobile && "max-sm:hidden")}>
      <div className="min-w-0">
        <h2 title={lane.name} className="wrap-anywhere text-base leading-tight text-primary">{lane.name}</h2>
        {lane.department && <p title={lane.department} className="mt-1 truncate text-xs text-muted-foreground">{lane.department}</p>}
      </div>
      {lane.canReorder ? <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={lane.tasks.map(({ id }) => id)} strategy={verticalListSortingStrategy}>{content}</SortableContext>
      </DndContext> : content}
    </section>
  )
}

export function DesignTaskBoard({ board }: { board: Board }) {
  const [selected, setSelected] = useState("")
  const lanes: Lane[] = board.people.map((person) => ({ ...person, canReorder: true, tasks: [] }))
  const byId = new Map(lanes.map((lane) => [lane.id, lane]))
  for (const task of board.items) {
    const id = task.assigneeId ?? "unassigned"
    let lane = byId.get(id)
    if (!lane) {
      lane = { id, name: task.assigneeId ? task.assigneeName : "Без исполнителя", department: "Исполнитель недоступен", canReorder: false, tasks: [] }
      byId.set(id, lane)
      lanes.push(lane)
    }
    lane.tasks.push(task)
  }
  const mobileLane = byId.has(selected) ? selected : lanes[0]?.id
  if (!lanes.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Включите доступ конструкторам в настройках ЦРП.</p>

  return (
    <div className="min-w-0 space-y-3">
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:hidden">
        <Label htmlFor="design-task-mobile-assignee">Очередь конструктора</Label>
        <Select value={mobileLane} onValueChange={setSelected}>
          <SelectTrigger id="design-task-mobile-assignee" className="w-full min-w-0 *:data-[slot=select-value]:line-clamp-none *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-w-[calc(100vw-2rem)]">{lanes.map(({ id, name }) => <SelectItem key={id} value={id} className="whitespace-normal wrap-anywhere">{name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="flex min-w-0 items-start gap-3 overflow-x-auto pb-2" aria-label="Доска конструкторов">
        {lanes.map((lane) => <TaskLane key={lane.id} lane={lane} version={board.queueVersions[lane.id] ?? 0} hiddenOnMobile={lane.id !== mobileLane} />)}
      </div>
    </div>
  )
}
