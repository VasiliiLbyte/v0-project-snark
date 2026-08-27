"use client"

import Link from "next/link"
import { Check, CheckCheck, CheckSquare, Pencil, Pin, Trash2 } from "lucide-react"
import { MessageBodyWithMentions } from "@/components/chat/message-body-with-mentions"
import { formatTime, getInitials } from "@/components/chat/chat-utils"
import { EmployeeAvatar } from "@/components/employees/employee-avatar"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/ui/message"
import { Bubble, BubbleContent, BubbleReactions } from "@/components/ui/bubble"
import { Marker, MarkerContent } from "@/components/ui/marker"
import {
  Attachment,
  AttachmentDownload,
  AttachmentIcon,
  AttachmentMeta,
  AttachmentName,
  AttachmentSize,
} from "@/components/ui/attachment"
import { cn } from "@/lib/utils"
import type { MentionCandidate } from "@/lib/mentions/parse"
import type { ChatMessage } from "@/types/portal"

const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const

interface MessageBubbleProps {
  message: ChatMessage
  isMine: boolean
  showAvatar: boolean
  showHeader: boolean
  canManage: boolean
  canCreateTask: boolean
  isEditing: boolean
  editingBody: string
  onEditingBodyChange: (value: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  onStartEdit: () => void
  onDelete: () => void
  onReply: () => void
  onCreateTask: () => void
  onToggleReaction?: (emoji: string) => void
  onTogglePin?: () => void
  mentionEmployees: MentionCandidate[]
  authorAvatarUrl?: string | null
  readReceipt?: "none" | "sent" | "read" | string
}

export function SystemMessageMarker({ message }: { message: ChatMessage }) {
  return (
    <Marker variant="separator" className="my-2 py-1">
      <MarkerContent className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
        {message.body}
        {message.linkedTaskId ? (
          <>
            {" "}
            <Link href={`/tasks/${message.linkedTaskId}`} className="underline">
              Открыть
            </Link>
          </>
        ) : null}
      </MarkerContent>
    </Marker>
  )
}

export function MessageBubble({
  message,
  isMine,
  showAvatar,
  showHeader,
  canManage,
  canCreateTask,
  isEditing,
  editingBody,
  onEditingBodyChange,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onDelete,
  onReply,
  onCreateTask,
  onToggleReaction,
  onTogglePin,
  mentionEmployees,
  authorAvatarUrl,
  readReceipt = "none",
}: MessageBubbleProps) {
  const align = isMine ? "end" : "start"
  const variant = isMine ? "primary" : "secondary"
  const reactions = Object.entries(message.reactions ?? {}).filter(([, ids]) => ids.length > 0)

  return (
    <Message align={align} className="group">
      {showAvatar ? (
        <MessageAvatar>
          <EmployeeAvatar
            name={message.authorName}
            initials={getInitials(isMine ? "Вы" : message.authorName)}
            avatarUrl={authorAvatarUrl}
            className="size-8 text-[10px]"
          />
        </MessageAvatar>
      ) : (
        <div className="w-8 shrink-0" aria-hidden="true" />
      )}

      <MessageContent className={cn(isMine && "items-end")}>
        {showHeader ? (
          <MessageHeader className={cn(isMine && "justify-end")}>
            <span>{isMine ? "Вы" : message.authorName}</span>
            {message.isPinned ? (
              <Pin className="ml-1 size-3 text-amber-500" aria-label="Закреплено" />
            ) : null}
          </MessageHeader>
        ) : null}

        <Bubble variant={variant} align={align} className="max-w-[min(100%,28rem)]">
          <BubbleContent className="rounded-2xl shadow-sm">
            {message.replyToBody ? (
              <div
                className={cn(
                  "mb-2 rounded-lg border-l-2 px-2 py-1 text-xs opacity-80",
                  isMine ? "border-primary-foreground/40" : "border-muted-foreground/40"
                )}
              >
                {message.replyToBody}
              </div>
            ) : null}

            {isEditing ? (
              <div className="space-y-2">
                <Textarea
                  value={editingBody}
                  onChange={(event) => onEditingBodyChange(event.target.value)}
                  rows={3}
                  className="bg-background text-foreground"
                />
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={onSaveEdit}>
                    Сохранить
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={onCancelEdit}>
                    Отмена
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <MessageBodyWithMentions
                  body={message.body}
                  employees={mentionEmployees}
                  className={cn("mt-0", isMine && "text-primary-foreground")}
                />
                {(message.attachments ?? []).map((file) => (
                  <Attachment key={file.key} className="mt-2">
                    <AttachmentIcon />
                    <AttachmentMeta>
                      <AttachmentName>{file.name}</AttachmentName>
                      <AttachmentSize bytes={file.size} />
                    </AttachmentMeta>
                    <AttachmentDownload
                      href={`/api/chat/channels/${message.channelId}/attachments/download?key=${encodeURIComponent(file.key)}`}
                      fileName={file.name}
                    />
                  </Attachment>
                ))}
              </>
            )}
          </BubbleContent>

          {reactions.length > 0 ? (
            <BubbleReactions side="bottom" align={isMine ? "end" : "start"}>
              {reactions.map(([emoji, ids]) => (
                <button
                  key={emoji}
                  type="button"
                  className="rounded-full px-1.5 py-0.5 text-xs hover:bg-background/80"
                  onClick={() => onToggleReaction?.(emoji)}
                >
                  {emoji} {ids.length}
                </button>
              ))}
            </BubbleReactions>
          ) : null}
        </Bubble>

        <MessageFooter className="gap-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <span className="inline-flex items-center gap-1 text-[11px] tabular-nums">
            {formatTime(message.createdAt)}
            {message.editedAt ? " · изм." : ""}
            {isMine && readReceipt === "read" ? (
              <CheckCheck className="size-3.5 text-sky-500" aria-label="Прочитано" />
            ) : isMine && readReceipt === "sent" ? (
              <Check className="size-3.5 opacity-70" aria-label="Отправлено" />
            ) : typeof readReceipt === "string" && readReceipt.startsWith("прочитано") ? (
              <span className="text-[10px] opacity-80">{readReceipt}</span>
            ) : null}
          </span>
          {!isEditing ? (
            <div className="flex flex-wrap gap-1">
              {onToggleReaction
                ? REACTION_EMOJIS.map((emoji) => (
                    <Button
                      key={emoji}
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-1.5 text-sm"
                      onClick={() => onToggleReaction(emoji)}
                      aria-label={`Реакция ${emoji}`}
                    >
                      {emoji}
                    </Button>
                  ))
                : null}
              {!isMine ? (
                <>
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onReply}>
                    Ответить
                  </Button>
                  {canCreateTask ? (
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onCreateTask}>
                      <CheckSquare className="mr-1 size-3" />
                      Задача
                    </Button>
                  ) : null}
                </>
              ) : null}
              {onTogglePin ? (
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onTogglePin}>
                  <Pin className="mr-1 size-3" />
                  {message.isPinned ? "Открепить" : "Закрепить"}
                </Button>
              ) : null}
              {canManage ? (
                <>
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onStartEdit}>
                    <Pencil className="mr-1 size-3" />
                    Изменить
                  </Button>
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onDelete}>
                    <Trash2 className="mr-1 size-3" />
                    Удалить
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </MessageFooter>
      </MessageContent>
    </Message>
  )
}
