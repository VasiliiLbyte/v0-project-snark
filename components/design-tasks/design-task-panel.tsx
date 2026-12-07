"use client"

import { Download } from "lucide-react"
import { DesignTaskActions, DesignTaskComment } from "@/components/design-tasks/design-task-actions"
import { designTaskDateLabel, DesignTaskParticipants, DesignTaskStatusBadge } from "@/components/design-tasks/design-task-card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { DesignTaskDetail, DesignTaskEventKind, DesignTaskFile, DesignTaskPerson } from "@/types/design-tasks"

const eventLabels: Record<DesignTaskEventKind, string> = {
  created: "Поставлена задача", start: "Задача взята в работу", comment: "Комментарий",
  submit: "Отправлено на согласование", return: "Возвращено на доработку", approve: "Результат принят", reassign: "Сменился исполнитель",
}
const timestamp = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
})

function TaskFiles({ taskId, files, label }: { taskId: string; files: DesignTaskFile[]; label: string }) {
  if (!files.length) return null
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">{label}</p>
      <ul aria-label={label} className="space-y-1">
        {files.map((file) => (
          <li key={file.id}>
            <a href={`/api/design-tasks/${taskId}/files/${file.id}`} className="flex items-start gap-2 rounded-sm text-secondary focus-visible:outline-2 focus-visible:outline-ring">
              <Download className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere hover:underline">{file.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TaskBrief({ task }: { task: DesignTaskDetail }) {
  const files = task.events.find(event => event.kind === "created")?.files ?? []
  return (
    <section id="design-task-brief" aria-labelledby="design-task-brief-title" tabIndex={-1}
      className="scroll-mt-4 space-y-3 rounded-lg border border-l-4 border-l-secondary bg-card p-4 sm:p-5">
      <h3 id="design-task-brief-title" className="text-lg font-semibold text-primary">Суть задачи</h3>
      {task.description
        ? <p className="whitespace-pre-wrap wrap-anywhere text-base leading-relaxed">{task.description}</p>
        : <p className="text-sm text-foreground/70">Описание не добавлено.</p>}
      <TaskFiles taskId={task.id} files={files} label="Исходные файлы" />
    </section>
  )
}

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
            {event.kind === "created" && event.files.length > 0
              ? <a href="#design-task-brief" className="text-secondary underline">К исходным файлам ({event.files.length})</a>
              : <TaskFiles taskId={task.id} files={event.files} label="Файлы результата" />}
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
      <SheetContent mobileToolsInHeader closeLabel="Закрыть задачу" className="w-full gap-0 sm:max-w-xl xl:max-w-2xl" onCloseAutoFocus={(event) => {
        event.preventDefault()
        const link = task && document.querySelector<HTMLAnchorElement>(`[data-design-task-link="${task.id}"]`)
        const target = link?.getClientRects().length ? link : document.getElementById("design-tasks-heading")
        target?.focus({ preventScroll: true })
      }}>
        <SheetHeader className="min-w-0 gap-2 border-b px-4 pr-20 max-sm:min-h-28 sm:px-6 sm:pr-12">
          <SheetTitle className="text-xl wrap-anywhere">{task?.title ?? "Задача недоступна"}</SheetTitle>
          <SheetDescription>{task ? `Задача № ${task.number}` : "Откройте задачу из своего списка."}</SheetDescription>
          {task && <div><DesignTaskStatusBadge status={task.status} /></div>}
        </SheetHeader>
        {task && <div className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          <TaskBrief task={task} />
          <dl className="grid min-w-0 gap-3 rounded-lg border bg-card p-4 text-sm sm:grid-cols-2">
            <DesignTaskParticipants task={task} />
            <div className="sm:col-span-2"><dt className="text-xs text-foreground/70">Желаемая дата готовности</dt><dd>{designTaskDateLabel(task.dueDate)}</dd></div>
          </dl>
          <DesignTaskActions key={`${task.id}-${task.version}`} task={task} people={people} userId={userId} />
          <Timeline task={task} />
        </div>}
      </SheetContent>
    </Sheet>
  )
}
