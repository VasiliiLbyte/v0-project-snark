"use client"

import { useMemo, type ReactNode } from "react"
import { useAutoAnimate } from "@formkit/auto-animate/react"
import { Pin } from "lucide-react"
import {
  MessageBubble,
  SystemMessageMarker,
} from "@/components/chat/message-bubble"
import { ChatEmptyState } from "@/components/chat/chat-empty-state"
import { canGroupMessages, dayKey, formatDay } from "@/components/chat/chat-utils"
import { Marker, MarkerContent } from "@/components/ui/marker"
import { MessageGroup } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { Skeleton } from "@/components/ui/skeleton"
import type { MentionCandidate } from "@/lib/mentions/parse"
import type { ChatMessage, Employee } from "@/types/portal"

interface MessageListProps {
  messages: ChatMessage[]
  pinnedMessages?: ChatMessage[]
  loading: boolean
  hasChannel: boolean
  currentUserId: string
  channelIsTask: boolean
  channelIsDirect?: boolean
  employeesByUserId: Map<string, Employee>
  mentionEmployees: MentionCandidate[]
  canEditOrDelete: (message: ChatMessage) => boolean
  editingMessageId: string | null
  editingBody: string
  onEditingBodyChange: (value: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  onStartEdit: (message: ChatMessage) => void
  onDelete: (messageId: string) => void
  onReply: (message: ChatMessage) => void
  onCreateTask: (message: ChatMessage) => void
  onToggleReaction?: (messageId: string, emoji: string) => void
  onTogglePin?: (message: ChatMessage) => void
  readByUserId?: Map<string, string>
  peerId?: string | null
  /** Id сообщения, после которого вставить маркер «Новые»; `__start__` — в начале ленты. */
  newDividerAfterId?: string | null
}

function MessageSkeletons() {
  return (
    <div className="space-y-4 px-1 py-2" aria-busy="true" aria-label="Загрузка сообщений">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`flex gap-2 ${i % 2 === 0 ? "" : "flex-row-reverse"}`}>
          <Skeleton className="size-8 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-14 w-48 rounded-2xl" />
          </div>
        </div>
      ))}
    </div>
  )
}

function resolveReadReceipt(
  message: ChatMessage,
  currentUserId: string,
  channelIsDirect: boolean,
  peerId: string | null | undefined,
  readByUserId: Map<string, string> | undefined
): "none" | "sent" | "read" {
  if (message.authorId !== currentUserId) return "none"
  if (!channelIsDirect || !peerId || !readByUserId) return "sent"
  const peerRead = readByUserId.get(peerId)
  if (!peerRead) return "sent"
  return new Date(peerRead).getTime() >= new Date(message.createdAt).getTime() ? "read" : "sent"
}

export function MessageList({
  messages,
  pinnedMessages = [],
  loading,
  hasChannel,
  currentUserId,
  channelIsTask,
  channelIsDirect = false,
  employeesByUserId,
  mentionEmployees,
  canEditOrDelete,
  editingMessageId,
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
  readByUserId,
  peerId,
  newDividerAfterId = null,
}: MessageListProps) {
  const [animateRef] = useAutoAnimate<HTMLDivElement>()

  const scrollDep = useMemo(
    () => `${messages.length}:${messages[messages.length - 1]?.id ?? ""}`,
    [messages]
  )

  if (!hasChannel) {
    return (
      <ChatEmptyState
        title="Здесь пока тихо"
        hint="Выберите сотрудника слева или откройте чат задачи — и переписка появится здесь."
      />
    )
  }

  if (loading && messages.length === 0) {
    return <MessageSkeletons />
  }

  if (messages.length === 0) {
    return (
      <ChatEmptyState
        title="Сообщений пока нет"
        hint="Напишите первым — коллеги увидят ваше сообщение в этом чате."
      />
    )
  }

  const items: ReactNode[] = []
  let lastDay: string | null = null

  if (pinnedMessages.length > 0) {
    items.push(
      <div
        key="pinned-bar"
        className="mb-3 space-y-1 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/30"
      >
        <p className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
          <Pin className="size-3.5" aria-hidden="true" />
          Закреплённые
        </p>
        {pinnedMessages.map((message) => (
          <p key={`pin-${message.id}`} className="truncate text-xs text-muted-foreground">
            {message.body}
          </p>
        ))}
      </div>
    )
  }

  if (newDividerAfterId === "__start__") {
    items.push(
      <Marker key="new-messages" variant="separator" className="my-3">
        <MarkerContent className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-foreground">
          Новые
        </MarkerContent>
      </Marker>
    )
  }

  for (let index = 0; index < messages.length; index++) {
    const message = messages[index]!
    const prev = index > 0 ? messages[index - 1]! : null
    const key = dayKey(message.createdAt)

    if (key !== lastDay) {
      lastDay = key
      items.push(
        <Marker key={`day-${key}`} variant="separator" className="my-3">
          <MarkerContent className="rounded-full bg-muted/80 px-3 py-1 text-xs font-medium">
            {formatDay(message.createdAt)}
          </MarkerContent>
        </Marker>
      )
    }

    if (newDividerAfterId && newDividerAfterId === (prev?.id ?? null)) {
      items.push(
        <Marker key={`new-before-${message.id}`} variant="separator" className="my-3">
          <MarkerContent className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-foreground">
            Новые
          </MarkerContent>
        </Marker>
      )
    }

    if (message.messageType === "system" || message.messageType === "task_created") {
      items.push(<SystemMessageMarker key={message.id} message={message} />)
      continue
    }

    const isMine = message.authorId === currentUserId
    const grouped =
      prev !== null &&
      prev.messageType === "user" &&
      canGroupMessages(prev.authorId, prev.createdAt, message.authorId, message.createdAt) &&
      dayKey(prev.createdAt) === key

    const author = employeesByUserId.get(message.authorId)

    items.push(
      <MessageGroup key={message.id} className={grouped ? "mt-0.5" : "mt-2"}>
        <MessageBubble
          message={message}
          isMine={isMine}
          showAvatar={!grouped}
          showHeader={!grouped}
          canManage={canEditOrDelete(message)}
          canCreateTask={!channelIsTask}
          isEditing={editingMessageId === message.id}
          editingBody={editingBody}
          onEditingBodyChange={onEditingBodyChange}
          onSaveEdit={onSaveEdit}
          onCancelEdit={onCancelEdit}
          onStartEdit={() => onStartEdit(message)}
          onDelete={() => onDelete(message.id)}
          onReply={() => onReply(message)}
          onCreateTask={() => onCreateTask(message)}
          onToggleReaction={(emoji) => onToggleReaction?.(message.id, emoji)}
          onTogglePin={() => onTogglePin?.(message)}
          mentionEmployees={mentionEmployees}
          authorAvatarUrl={author?.avatarUrl}
          readReceipt={resolveReadReceipt(
            message,
            currentUserId,
            channelIsDirect,
            peerId,
            readByUserId
          )}
        />
      </MessageGroup>
    )
  }

  return (
    <MessageScroller className="min-h-0 flex-1">
      <MessageScrollerViewport>
        <MessageScrollerContent dependency={scrollDep}>
          <div ref={animateRef} className="flex flex-col">
            {items}
          </div>
        </MessageScrollerContent>
      </MessageScrollerViewport>
    </MessageScroller>
  )
}
