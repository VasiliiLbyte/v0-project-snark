"use client"

import { TaskInlineChat } from "@/components/tasks/task-inline-chat"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { TaskDetail } from "@/types/portal"

interface TaskDetailTabsProps {
  task: TaskDetail
  currentUserId: string
  tab: string
  commentBody: string
  onTab: (value: string) => void
  onCommentBody: (value: string) => void
  onApply: (task: TaskDetail) => void
}

async function reload(taskId: string, onApply: (task: TaskDetail) => void) {
  const detailRes = await fetch(`/api/tasks/${taskId}`)
  if (!detailRes.ok) return
  const body = (await detailRes.json()) as { item: TaskDetail }
  if (body.item) onApply(body.item)
}

export function TaskDetailTabs({
  task,
  currentUserId,
  tab,
  commentBody,
  onTab,
  onCommentBody,
  onApply,
}: TaskDetailTabsProps) {
  return (
    <Tabs value={tab} onValueChange={onTab}>
      <TabsList>
        <TabsTrigger value="comments">Комментарии</TabsTrigger>
        <TabsTrigger value="activity">История</TabsTrigger>
        <TabsTrigger value="files">Файлы</TabsTrigger>
        <TabsTrigger value="chat">Чат</TabsTrigger>
      </TabsList>
      <TabsContent value="comments" className="space-y-2">
        {task.comments.map((comment) => (
          <div key={comment.id} className="rounded border p-2 text-sm">
            <div className="text-xs text-muted-foreground">{comment.authorName}</div>
            <div>{comment.body}</div>
          </div>
        ))}
        <div className="flex gap-2">
          <Input value={commentBody} onChange={(e) => onCommentBody(e.target.value)} placeholder="Комментарий" />
          <Button
            type="button"
            onClick={() => {
              if (!commentBody.trim()) return
              void fetch(`/api/tasks/${task.id}/comments`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ body: commentBody.trim() }),
              }).then(() => {
                onCommentBody("")
                void reload(task.id, onApply)
              })
            }}
          >
            Отправить
          </Button>
        </div>
      </TabsContent>
      <TabsContent value="activity" className="space-y-2">
        {(task.activity ?? []).map((item) => (
          <div key={item.id} className="text-xs text-muted-foreground">
            {item.actorName ?? "Система"}: {item.action}
            {item.field ? ` (${item.field})` : ""}
          </div>
        ))}
      </TabsContent>
      <TabsContent value="files" className="space-y-2">
        {task.attachments.map((file) => (
          <a
            key={file.id}
            className="block text-sm text-primary hover:underline"
            href={`/api/tasks/${task.id}/attachments/${file.id}/download`}
          >
            {file.fileName}
          </a>
        ))}
        <Input
          type="file"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const formData = new FormData()
            formData.append("file", file)
            void fetch(`/api/tasks/${task.id}/attachments`, { method: "POST", body: formData }).then(() =>
              reload(task.id, onApply)
            )
          }}
        />
      </TabsContent>
      <TabsContent value="chat">
        <TaskInlineChat taskId={task.id} currentUserId={currentUserId} />
      </TabsContent>
    </Tabs>
  )
}
