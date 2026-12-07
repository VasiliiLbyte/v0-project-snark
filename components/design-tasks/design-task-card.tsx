import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { designTaskStatusLabels, type DesignTaskStatus, type DesignTaskSummary } from "@/types/design-tasks"

const statusClasses: Record<DesignTaskStatus, string> = {
  assigned: "bg-muted text-foreground/80",
  in_progress: "bg-accent/20 text-primary",
  in_review: "bg-secondary/10 text-secondary",
  rework: "bg-destructive/10 text-foreground",
  completed: "bg-success/20 text-foreground",
}

export function DesignTaskStatusBadge({ status }: { status: DesignTaskStatus }) {
  return <Badge variant="outline" className={statusClasses[status]}>{designTaskStatusLabels[status]}</Badge>
}

export function designTaskDateLabel(value: string | null): string {
  return value ? value.split("-").reverse().join(".") : "—"
}

export function DesignTaskParticipants({ task }: { task: DesignTaskSummary }) {
  return (
    <>
      <div className="min-w-0">
        <dt className="text-xs text-foreground/70">Постановщик</dt>
        <dd className="wrap-anywhere">{task.authorName}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-foreground/70">Исполнитель</dt>
        <dd className="wrap-anywhere">{task.assigneeId ? task.assigneeName : "Исполнитель недоступен"}</dd>
      </div>
    </>
  )
}

export function DesignTaskCard({ task, href, children }: {
  task: DesignTaskSummary; href: string; children?: React.ReactNode;
}) {
  return (
    <Card className="min-w-0 gap-2 rounded-lg py-3 px-3 shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">№ {task.number}</span>
        <DesignTaskStatusBadge status={task.status} />
      </div>
      <Link href={href} prefetch={false} scroll={false} data-design-task-link={task.id}
        className="rounded-sm text-sm font-semibold text-primary wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        {task.title}
      </Link>
      <dl className="grid gap-2 text-sm">
        <DesignTaskParticipants task={task} />
      </dl>
      {task.dueDate && <p className="text-xs text-muted-foreground">К {designTaskDateLabel(task.dueDate)}</p>}
      {children}
    </Card>
  )
}
