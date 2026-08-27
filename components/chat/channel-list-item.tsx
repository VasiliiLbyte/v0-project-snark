"use client"

import { ClipboardList, MessageSquare, Users } from "lucide-react"
import { EmployeeAvatar } from "@/components/employees/employee-avatar"
import { cn } from "@/lib/utils"
import type { ChatChannel } from "@/types/portal"
import {
  channelTitle,
  getInitials,
  type PresenceStatus,
} from "@/components/chat/chat-utils"

const presenceDotClass: Record<PresenceStatus, string> = {
  online: "bg-emerald-500",
  away: "bg-amber-400",
  offline: "bg-muted-foreground/40",
}

interface ChannelListItemProps {
  channel: ChatChannel
  active: boolean
  onSelect: (channelId: string) => void
  peerAvatarUrl?: string | null
  presence?: PresenceStatus
}

function ChannelTypeIcon({ type }: { type: ChatChannel["type"] }) {
  if (type === "task") return <ClipboardList className="size-4" aria-hidden="true" />
  if (type === "direct") return <MessageSquare className="size-4" aria-hidden="true" />
  return <Users className="size-4" aria-hidden="true" />
}

export function ChannelListItem({
  channel,
  active,
  onSelect,
  peerAvatarUrl,
  presence = "offline",
}: ChannelListItemProps) {
  const title = channelTitle(channel)
  const preview = channel.lastMessage?.body ?? "Нет сообщений"
  const showAvatar = channel.type === "direct"

  return (
    <button
      type="button"
      onClick={() => onSelect(channel.id)}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "hover:bg-muted/80"
      )}
    >
      <div className="relative shrink-0">
        {showAvatar ? (
          <EmployeeAvatar
            name={title}
            initials={getInitials(title)}
            avatarUrl={peerAvatarUrl}
            className="size-9 text-xs"
          />
        ) : (
          <div
            className={cn(
              "flex size-9 items-center justify-center rounded-full",
              active ? "bg-primary-foreground/15 text-primary-foreground" : "bg-muted text-muted-foreground"
            )}
          >
            <ChannelTypeIcon type={channel.type} />
          </div>
        )}
        {showAvatar ? (
          <span
            className={cn(
              "absolute bottom-0 right-0 size-2.5 rounded-full ring-2",
              active ? "ring-primary" : "ring-background",
              presenceDotClass[presence]
            )}
            aria-hidden="true"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-medium">{title}</span>
          {channel.unreadCount > 0 ? (
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                active
                  ? "bg-primary-foreground text-primary"
                  : "bg-destructive text-destructive-foreground"
              )}
            >
              {channel.unreadCount > 99 ? "99+" : channel.unreadCount}
            </span>
          ) : null}
        </div>
        <p
          className={cn(
            "truncate text-xs",
            active ? "text-primary-foreground/75" : "text-muted-foreground"
          )}
        >
          {preview}
        </p>
      </div>
    </button>
  )
}
