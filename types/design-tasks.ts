export const DESIGN_TASKS_PATH = "/workspace/design-tasks"
export const DESIGN_TASKS_TITLE = "Задачи конструкторам"
export const DESIGN_TASK_NOTIFICATION_ENTITY = "design_task"
export const DESIGN_TASK_MAX_FILE_BYTES = 50 * 1024 * 1024
export const DESIGN_TASK_MAX_FILES = 20
export const DESIGN_TASK_FILE_CONTENT_TYPE = "application/octet-stream"

export const designTaskStatuses = ["assigned", "in_progress", "in_review", "rework", "completed"] as const
export const designTaskActiveStatuses = ["assigned", "in_progress", "rework"] as const
export type DesignTaskStatus = (typeof designTaskStatuses)[number]
export const designTaskStatusLabels: Record<DesignTaskStatus, string> = {
  assigned: "Назначена", in_progress: "В работе", in_review: "На согласовании",
  rework: "На доработке", completed: "Выполнена",
}

export const designTaskViews = ["queue", "review", "completed"] as const
export type DesignTaskView = (typeof designTaskViews)[number]
export type DesignTaskScope = "team" | "mine"
export type DesignTaskAction = "start" | "submit" | "return" | "approve" | "reassign" | "comment"
export type DesignTaskEventKind = "created" | DesignTaskAction

export interface DesignTaskAccess {
  userId: string
  canAssign: boolean
  canExecute: boolean
}

export interface DesignTaskPerson {
  id: string
  name: string
  department: string | null
}

export interface DesignTaskSummary {
  id: string
  number: number
  title: string
  status: DesignTaskStatus
  dueDate: string | null
  authorId: string | null
  authorName: string
  assigneeId: string | null
  assigneeName: string
}

export interface DesignTaskFile {
  id: string
  name: string
  size: number
}

export interface DesignTaskEvent {
  id: string
  kind: DesignTaskEventKind
  actorName: string
  text: string | null
  createdAt: string
  files: DesignTaskFile[]
}

export interface DesignTaskDetail extends DesignTaskSummary {
  description: string | null
  version: number
  actions: DesignTaskAction[]
  events: DesignTaskEvent[]
}

export interface DesignTaskBoard {
  items: DesignTaskSummary[]
  people: DesignTaskPerson[]
  queueVersions: Record<string, number>
  page: number
  pageCount: number
}

export interface DesignTaskSettings {
  authorIds: string[]
  departmentIds: string[]
}
