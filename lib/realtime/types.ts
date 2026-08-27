import type { ChatMessage } from "@/types/portal"

export type ChatPresenceStatus = "online" | "away" | "offline"

export type ChatMessageReactions = Record<string, string[]>

export type RealtimeEvent =
  | {
      type: "message.new"
      channelId: string
      message: ChatMessage
      memberIds: string[]
    }
  | {
      type: "message.updated"
      channelId: string
      message: ChatMessage
      memberIds: string[]
    }
  | {
      type: "message.deleted"
      channelId: string
      messageId: string
      memberIds: string[]
    }
  | {
      type: "channel.updated"
      channelId: string
      memberIds: string[]
    }
  | {
      type: "notification.new"
      userId: string
      notification: {
        id: string
        type: string
        title: string
        entityType: string | null
        entityId: string | null
        createdAt: string
      }
    }
  | {
      type: "typing"
      channelId: string
      userId: string
      userName: string
      memberIds: string[]
    }
  | {
      type: "presence"
      userId: string
      status: ChatPresenceStatus
      memberIds?: string[]
    }
  | {
      type: "read"
      channelId: string
      userId: string
      lastReadAt: string
      memberIds: string[]
    }
  | {
      type: "reaction"
      channelId: string
      messageId: string
      reactions: ChatMessageReactions
      memberIds: string[]
    }
