"use client"

import Link from "next/link"
import { Menu, Pin, Search, UserPlus, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { channelTitle, type PresenceStatus } from "@/components/chat/chat-utils"
import type { ChatChannel } from "@/types/portal"
import { cn } from "@/lib/utils"

interface ChannelHeaderProps {
  channel: ChatChannel | null
  canManageMembers: boolean
  onOpenMembers: () => void
  onAddMember: () => void
  onOpenSidebar?: () => void
  messageSearch?: string
  onMessageSearchChange?: (value: string) => void
  presence?: PresenceStatus
}

const presenceLabel: Record<PresenceStatus, string> = {
  online: "В сети",
  away: "Отошёл",
  offline: "Не в сети",
}

export function ChannelHeader({
  channel,
  canManageMembers,
  onOpenMembers,
  onAddMember,
  onOpenSidebar,
  messageSearch = "",
  onMessageSearchChange,
  presence,
}: ChannelHeaderProps) {
  return (
    <div className="space-y-3 border-b border-border/60 pb-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          {onOpenSidebar ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="mt-0.5 shrink-0 lg:hidden"
              onClick={onOpenSidebar}
              aria-label="Открыть список чатов"
            >
              <Menu className="size-5" />
            </Button>
          ) : null}
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {channel ? channelTitle(channel) : "Выберите диалог"}
            </h2>
            {channel?.type === "direct" ? (
              <p className="text-sm text-muted-foreground">
                Личная переписка
                {presence ? ` · ${presenceLabel[presence]}` : ""}
              </p>
            ) : channel?.type === "task" ? (
              <p className="text-sm text-muted-foreground">
                Чат задачи
                {channel.taskId ? (
                  <>
                    {" · "}
                    <Link href={`/tasks/${channel.taskId}`} className="underline underline-offset-2">
                      Открыть задачу
                    </Link>
                  </>
                ) : null}
              </p>
            ) : channel ? (
              <p className="text-sm text-muted-foreground">Участников: {channel.memberCount}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Выберите чат слева или найдите коллегу</p>
            )}
          </div>
        </div>

        {channel ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl"
              onClick={onOpenMembers}
            >
              <Users className="mr-1 size-4" />
              Участники
              <Badge variant="secondary" className="ml-1.5 rounded-md">
                {channel.memberCount}
              </Badge>
            </Button>
            {canManageMembers ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-xl"
                onClick={onAddMember}
              >
                <UserPlus className="mr-1 size-4" />
                Добавить
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {channel && onMessageSearchChange ? (
        <div className="relative">
          <Search
            className={cn("pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground")}
            aria-hidden="true"
          />
          <Input
            value={messageSearch}
            onChange={(event) => onMessageSearchChange(event.target.value)}
            placeholder="Поиск в переписке..."
            className="rounded-xl pl-9"
            aria-label="Поиск сообщений"
          />
          <Pin className="sr-only" aria-hidden="true" />
        </div>
      ) : null}
    </div>
  )
}
