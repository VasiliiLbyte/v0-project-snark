"use client"

import { Download } from "lucide-react"
import { DesignTaskActions, DesignTaskComment } from "@/components/design-tasks/design-task-actions"
import { designTaskDateLabel, DesignTaskStatusBadge } from "@/components/design-tasks/design-task-card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { DesignTaskDetail, DesignTaskEventKind, DesignTaskPerson } from "@/types/design-tasks"

const eventLabels: Record<DesignTaskEventKind, string> = {
  created: "Поставлена задача", start: "Задача взята в работу", comment: "Комментарий",
  submit: "Отправлено на согласование", return: "Возвращено на доработку", approve: "Результат принят", reassign: "Сменился исполнитель",
}
const timestamp = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
})

function Timeline({ task }: { task: DesignTaskDetail }) {
  return (
    <section aria-labelledby="design-task-history" className="space-y-3">
      <h3 id="design-task-history" className="text-lg">История и комментарии</h3>
      <ol className="divide-y rounded-lg border bg-card">
        {task.events.map((event) => (
          <li key={event.id} className="space-y-2 p-3 text-sm sm:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="font-semibold">{eventLabels[event.kind]}</p>
              <time dateTime={event.createdAt} className="text-xs text-foreground/70">{timestamp.format(new Date(event.createdAt))}</time>
            </div>
            <p className="text-xs text-foreground/75 wrap-anywhere">{event.actorName}</p>
            {event.text && <p className="whitespace-pre-wrap wrap-anywhere">{event.text}</p>}
            {event.files.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium">{event.kind === "created" ? "Исходные файлы" : "Файлы результата"}</p>
                <ul className="space-y-1">
                  {event.files.map((file) => (
                    <li key={file.id}>
                      <a href={`/api/design-tasks/${task.id}/files/${file.id}`} className="flex items-start gap-2 rounded-sm text-secondary focus-visible:outline-2 focus-visible:outline-ring">
                        <Download className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 wrap-anywhere hover:underline">{file.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ol>
      {task.actions.includes("comment") && <DesignTaskComment key={task.id} taskId={task.id} />}
    </section>
  )
}

export function DesignTaskPanel({ task, opened, people, userId, onClose }: {
  task: DesignTaskDetail | null; opened: boolean; people: DesignTaskPerson[]; userId: string; onClose: () => void;
}) {
  return (
    <Sheet open={opened} onOpenChange={(value) => { if (!value) onClose() }}>
      <SheetContent closeLabel="Закрыть задачу" className="w-full gap-0 sm:max-w-xl xl:max-w-2xl" onCloseAutoFocus={(event) => {
        event.preventDefault()
        const link = task && document.querySelector<HTMLAnchorElement>(`[data-design-task-link="${task.id}"]`)
        const target = link?.getClientRects().length ? link : document.getElementById("design-tasks-heading")
        target?.focus({ preventScroll: true })
      }}>
        <SheetHeader className="min-w-0 gap-2 border-b px-4 pr-12 sm:px-6 sm:pr-12">
          <SheetTitle className="text-xl wrap-anywhere">{task?.title ?? "Задача недоступна"}</SheetTitle>
          <SheetDescription>{task ? `Задача № ${task.number}` : "Откройте задачу из своего списка."}</SheetDescription>
          {task && <div><DesignTaskStatusBadge status={task.status} /></div>}
        </SheetHeader>
        {task && <div className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          <dl className="grid min-w-0 gap-3 rounded-lg border bg-card p-3 text-sm sm:p-4">
            <div><dt className="text-xs text-foreground/70">Постановщик</dt><dd className="wrap-anywhere">{task.authorName}</dd></div>
            <div><dt className="text-xs text-foreground/70">Конструктор</dt><dd className="wrap-anywhere">{task.assigneeName}</dd></div>
            <div><dt className="text-xs text-foreground/70">Желаемая дата готовности</dt><dd>{designTaskDateLabel(task.dueDate)}</dd></div>
          </dl>
          {task.description && <p className="text-sm whitespace-pre-wrap wrap-anywhere">{task.description}</p>}
          <DesignTaskActions key={`${task.id}-${task.version}`} task={task} people={people} userId={userId} />
          <Timeline task={task} />
        </div>}
      </SheetContent>
    </Sheet>
  )
}
