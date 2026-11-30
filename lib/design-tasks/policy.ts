import { designTaskActiveStatuses, type DesignTaskAccess, type DesignTaskAction, type DesignTaskStatus } from "@/types/design-tasks"

export class DesignTaskError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

export function designTaskIsActive(status: DesignTaskStatus): boolean {
  return designTaskActiveStatuses.some((value) => value === status)
}

export function designTaskActions(actor: DesignTaskAccess, task: {
  authorId: string | null; assigneeId: string | null; status: DesignTaskStatus;
}): DesignTaskAction[] {
  if (task.status === "completed") return []
  const author = actor.canAssign && task.authorId === actor.userId
  const assignee = actor.canExecute && task.assigneeId === actor.userId
  const actions: DesignTaskAction[] = []
  if (author || assignee) actions.push("comment")
  if (designTaskIsActive(task.status)) {
    if (author) actions.push("reassign")
    if (assignee) {
      if (task.status !== "in_progress") actions.push("start")
      actions.push("submit")
    }
  }
  if (author && task.status === "in_review") actions.push("approve", "return")
  return actions
}

export function moveDesignTask<T extends { id: string }>(items: T[], id: string, beforeId: string | null): T[] {
  const item = items.find((candidate) => candidate.id === id)
  if (!item) throw new DesignTaskError("Задача больше не в очереди", 409)
  if (beforeId === id) return items
  const next = items.filter((candidate) => candidate.id !== id)
  const index = beforeId ? next.findIndex((candidate) => candidate.id === beforeId) : next.length
  if (index === -1) throw new DesignTaskError("Очередь изменилась. Повторите перестановку", 409)
  next.splice(index, 0, item)
  return next
}
