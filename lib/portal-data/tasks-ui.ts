import type { TaskPriority, TaskStatus } from "@/types/portal"

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  new: "Новая",
  in_progress: "В работе",
  review: "На проверке",
  done: "Выполнена",
  cancelled: "Отменена",
}

export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
  critical: "Критический",
}

export const TASK_STATUS_OPTIONS: TaskStatus[] = [
  "new",
  "in_progress",
  "review",
  "done",
  "cancelled",
]

export const TASK_PRIORITY_OPTIONS: TaskPriority[] = ["low", "medium", "high", "critical"]

/** Tailwind classes for priority strip / chip (brand-friendly, no purple bias). */
export const TASK_PRIORITY_STRIP: Record<TaskPriority, string> = {
  low: "bg-slate-400",
  medium: "bg-sky-500",
  high: "bg-amber-500",
  critical: "bg-red-600",
}

export const TASK_STATUS_ACCENT: Record<TaskStatus, string> = {
  new: "border-t-slate-400",
  in_progress: "border-t-sky-500",
  review: "border-t-violet-500",
  done: "border-t-emerald-500",
  cancelled: "border-t-zinc-400",
}
