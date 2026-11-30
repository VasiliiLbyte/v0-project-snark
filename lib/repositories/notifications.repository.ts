import "server-only"
import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { db } from "@/lib/db/client"
import { notifications } from "@/lib/db/schema"
import { isMockDb } from "@/lib/config/mode"
import { getRealtimeBus } from "@/lib/realtime/bus"

export type NotificationType =
  | "task_assigned"
  | "design_task_update"
  | "mention"
  | "task_comment"
  | "protocol_task"
  | "task_due_soon"
  | "task_overdue"
  | "shop_remark_created"
  | "shop_remark_assigned"
  | "shop_remark_due_changed"
  | "shop_remark_started"
  | "shop_remark_resolved"
  | "shop_remark_rejected"

export interface PortalNotification {
  id: string
  userId: string
  type: NotificationType | string
  title: string
  entityType: string | null
  entityId: string | null
  readAt: string | null
  createdAt: string
}

const mockNotifications: PortalNotification[] = []

function mapRow(row: {
  id: string
  userId: string
  type: string
  title: string
  entityType: string | null
  entityId: string | null
  readAt: Date | null
  createdAt: Date
}): PortalNotification {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    entityType: row.entityType,
    entityId: row.entityId,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }
}

export function publishNotification(item: PortalNotification): void {
  getRealtimeBus().publish({
    type: "notification.new",
    userId: item.userId,
    notification: {
      id: item.id,
      type: item.type,
      title: item.title,
      entityType: item.entityType,
      entityId: item.entityId,
      createdAt: item.createdAt,
    },
  })
}

interface CreateNotificationInput {
  userId: string
  type: NotificationType
  title: string
  entityType?: string | null
  entityId?: string | null
}

export async function insertNotification(
  input: CreateNotificationInput,
  writer: Pick<typeof db, "insert">,
): Promise<PortalNotification> {
  const [row] = await writer.insert(notifications).values({
    userId: input.userId,
    type: input.type,
    title: input.title,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
  }).returning()
  return mapRow(row)
}

export async function createNotification(input: CreateNotificationInput): Promise<PortalNotification> {
  if (isMockDb()) {
    const item: PortalNotification = {
      id: crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      title: input.title,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      readAt: null,
      createdAt: new Date().toISOString(),
    }
    mockNotifications.unshift(item)
    publishNotification(item)
    return item
  }

  const item = await insertNotification(input, db)
  publishNotification(item)
  return item
}

export async function listNotifications(
  userId: string,
  limit = 20
): Promise<{ items: PortalNotification[]; unreadCount: number }> {
  if (isMockDb()) {
    const items = mockNotifications.filter((n) => n.userId === userId).slice(0, limit)
    const unreadCount = mockNotifications.filter((n) => n.userId === userId && !n.readAt).length
    return { items, unreadCount }
  }

  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit)

  const [unreadRow] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))

  return {
    items: rows.map(mapRow),
    unreadCount: Number(unreadRow?.value ?? 0),
  }
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<PortalNotification | null> {
  if (isMockDb()) {
    const item = mockNotifications.find((n) => n.id === notificationId && n.userId === userId)
    if (!item) return null
    item.readAt = new Date().toISOString()
    return item
  }

  const [row] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
    .returning()

  return row ? mapRow(row) : null
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  if (isMockDb()) {
    let count = 0
    for (const item of mockNotifications) {
      if (item.userId === userId && !item.readAt) {
        item.readAt = new Date().toISOString()
        count++
      }
    }
    return count
  }

  const updated = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id })

  return updated.length
}
