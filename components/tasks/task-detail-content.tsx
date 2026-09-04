"use client"

import Link from "next/link"
import { TaskDetailPanel } from "@/components/tasks/task-detail-panel"
import { Button } from "@/components/ui/button"
import type { Employee, TaskDetail } from "@/types/portal"

interface TaskDetailContentProps {
  task: TaskDetail
  employees: Employee[]
  currentUserId: string
}

export function TaskDetailContent({ task, employees, currentUserId }: TaskDetailContentProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/tasks">К доске</Link>
        </Button>
      </div>
      <TaskDetailPanel
        taskId={task.id}
        open
        onOpenChange={() => undefined}
        employees={employees}
        currentUserId={currentUserId}
        embedded
        initialTask={task}
      />
    </div>
  )
}
