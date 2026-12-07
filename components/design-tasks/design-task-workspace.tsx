"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { DesignTaskBoard } from "@/components/design-tasks/design-task-board"
import { DesignTaskCard } from "@/components/design-tasks/design-task-card"
import { DesignTaskCreate } from "@/components/design-tasks/design-task-create"
import { DesignTaskPanel } from "@/components/design-tasks/design-task-panel"
import { Button } from "@/components/ui/button"
import { useRealtimeEvents } from "@/hooks/use-realtime-events"
import { designTasksHref } from "@/lib/design-tasks/client"
import {
  DESIGN_TASK_NOTIFICATION_ENTITY, designTaskViews,
  type DesignTaskAccess, type DesignTaskBoard as Board, type DesignTaskDetail, type DesignTaskScope, type DesignTaskView,
} from "@/types/design-tasks"

const viewLabels: Record<DesignTaskView, string> = { queue: "Очередь", review: "На согласовании", completed: "Выполненные" }

export function DesignTaskWorkspace({ access, board, scope, view, taskId, task }: {
  access: DesignTaskAccess & { name: string }; board: Board; scope: DesignTaskScope; view: DesignTaskView; taskId?: string; task: DesignTaskDetail | null;
}) {
  const router = useRouter()
  const candidates = board.people.filter(({ id }) => id !== access.userId)
  const teamQueue = view === "queue" && scope === "team"
  useRealtimeEvents({
    onEvent: (event) => {
      if (event.type === "notification.new" && event.notification.entityType === DESIGN_TASK_NOTIFICATION_ENTITY) router.refresh()
    },
    onFallbackPoll: () => router.refresh(),
  })

  return (
    <div className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-3">
          {access.canAssign && access.canExecute && (
            <nav className="flex flex-wrap gap-2" aria-label="Вид очереди">
              <Button asChild variant={scope === "team" ? "secondary" : "outline"} size="sm">
                <Link href={designTasksHref(view, "team")} scroll={false} aria-current={scope === "team" ? "page" : undefined}>Общая доска</Link>
              </Button>
              <Button asChild variant={scope === "mine" ? "secondary" : "outline"} size="sm">
                <Link href={designTasksHref(view, "mine")} scroll={false} aria-current={scope === "mine" ? "page" : undefined}>Моя очередь</Link>
              </Button>
            </nav>
          )}
          <nav className="flex flex-wrap gap-2" aria-label="Состояние задач">
            {designTaskViews.map((item) => (
              <Button asChild key={item} variant={item === view ? "secondary" : "outline"} size="sm">
                <Link href={designTasksHref(item, scope)} scroll={false} aria-current={item === view ? "page" : undefined}>{viewLabels[item]}</Link>
              </Button>
            ))}
          </nav>
        </div>
        {access.canAssign && <DesignTaskCreate authorName={access.name} people={candidates} onCreated={(id) => router.push(designTasksHref("queue", "team", 1, id), { scroll: false })} />}
      </header>
      {teamQueue ? <DesignTaskBoard board={board} /> : board.items.length ? (
        <ul className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={viewLabels[view]}>
          {board.items.map((item) => <li key={item.id} className="min-w-0">
            <DesignTaskCard task={item} href={designTasksHref(view, scope, board.page, item.id)} />
          </li>)}
        </ul>
      ) : <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Здесь пока нет задач.</p>}
      {board.pageCount > 1 && (
        <nav className="flex flex-wrap items-center gap-2" aria-label="Страницы задач">
          {board.page > 1 && <Button asChild variant="outline" size="sm"><Link href={designTasksHref(view, scope, board.page - 1)}>Назад</Link></Button>}
          <span className="text-sm text-muted-foreground">{board.page} из {board.pageCount}</span>
          {board.page < board.pageCount && <Button asChild variant="outline" size="sm"><Link href={designTasksHref(view, scope, board.page + 1)}>Далее</Link></Button>}
        </nav>
      )}
      <DesignTaskPanel task={task} opened={Boolean(taskId)} people={board.people} userId={access.userId}
        onClose={() => router.replace(designTasksHref(view, scope, board.page), { scroll: false })} />
    </div>
  )
}
