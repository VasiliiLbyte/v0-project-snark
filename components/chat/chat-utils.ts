import type { ChatChannel } from "@/types/portal"

export type PresenceStatus = "online" | "away" | "offline"

export function formatTime(value: string): string {
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value))
  } catch {
    return value
  }
}

export function formatDay(value: string): string {
  try {
    const date = new Date(value)
    const today = new Date()
    const yesterday = new Date()
    yesterday.setDate(today.getDate() - 1)

    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()

    if (sameDay(date, today)) return "Сегодня"
    if (sameDay(date, yesterday)) return "Вчера"

    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date)
  } catch {
    return value
  }
}

export function channelTitle(channel: ChatChannel): string {
  if (channel.type === "direct") return channel.peerName ?? "Личный чат"
  if (channel.type === "task") return channel.name ?? "Чат задачи"
  return channel.name ?? "Групповой чат"
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
}

/** Map HR / portal employee status to a chat presence stub. */
export function presenceFromEmployeeStatus(
  status: string | null | undefined
): PresenceStatus {
  switch (status) {
    case "active":
    case "online":
      return "online"
    case "vacation":
    case "remote":
    case "away":
      return "away"
    default:
      return "offline"
  }
}

export function dayKey(value: string): string {
  try {
    const d = new Date(value)
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  } catch {
    return value
  }
}

export function canGroupMessages(
  prevAuthorId: string,
  prevCreatedAt: string,
  nextAuthorId: string,
  nextCreatedAt: string,
  windowMs = 5 * 60 * 1000
): boolean {
  if (prevAuthorId !== nextAuthorId) return false
  const prev = new Date(prevCreatedAt).getTime()
  const next = new Date(nextCreatedAt).getTime()
  if (Number.isNaN(prev) || Number.isNaN(next)) return false
  return Math.abs(next - prev) <= windowMs
}
