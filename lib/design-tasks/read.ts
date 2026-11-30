import "server-only"
import { and, asc, count, desc, eq, inArray } from "drizzle-orm"
import { writeAuditLog } from "@/lib/audit/log"
import { db } from "@/lib/db/client"
import { designTaskEvents, designTaskFiles, designTaskQueues, designTasks } from "@/lib/db/schema"
import { listDesignTaskPeople, type DesignTaskActor, type DesignTaskTransaction } from "@/lib/design-tasks/access"
import { designTaskActions, DesignTaskError } from "@/lib/design-tasks/policy"
import type { DesignTaskQuery } from "@/lib/validators/design-tasks"
import {
  DESIGN_TASK_NOTIFICATION_ENTITY, designTaskActiveStatuses, type DesignTaskBoard, type DesignTaskDetail, type DesignTaskFile,
} from "@/types/design-tasks"

export const designTaskSummaryFields = {
  id: designTasks.id, number: designTasks.number, title: designTasks.title, status: designTasks.status,
  dueDate: designTasks.dueDate, authorId: designTasks.authorId, authorName: designTasks.authorName,
  assigneeId: designTasks.assigneeId, assigneeName: designTasks.assigneeName,
}

const activeTasks = inArray(designTasks.status, designTaskActiveStatuses)

function visibleTasks(actor: DesignTaskActor) {
  return actor.canAssign ? undefined : eq(designTasks.assigneeId, actor.userId)
}

export async function countOpenDesignTasks(actor: DesignTaskActor) {
  const [row] = await db.select({ total: count() }).from(designTasks).where(and(visibleTasks(actor), activeTasks))
  return row?.total ?? 0
}

export async function listDesignTaskBoard(actor: DesignTaskActor, query: DesignTaskQuery): Promise<DesignTaskBoard> {
  const mine = !actor.canAssign || query.scope === "mine"
  const scope = mine ? eq(designTasks.assigneeId, actor.userId) : undefined
  const people = await listDesignTaskPeople(actor)
  if (query.view === "queue") {
    return db.transaction(async (tx) => {
      const items = await tx.select(designTaskSummaryFields).from(designTasks).where(and(activeTasks, scope))
        .orderBy(asc(designTasks.queuePosition), asc(designTasks.number))
      const versions = people.length ? await tx.select().from(designTaskQueues)
        .where(inArray(designTaskQueues.assigneeId, people.map(({ id }) => id))) : []
      return { items, people, queueVersions: Object.fromEntries(versions.map((row) => [row.assigneeId, row.version])), page: 1, pageCount: 1 }
    }, { isolationLevel: "repeatable read", accessMode: "read only" })
  }

  const filter = and(scope, eq(designTasks.status, query.view === "review" ? "in_review" : "completed"))
  const [{ total }] = await db.select({ total: count() }).from(designTasks).where(filter)
  const pageSize = 30
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(query.page, pageCount)
  const items = await db.select(designTaskSummaryFields).from(designTasks).where(filter)
    .orderBy(desc(designTasks.updatedAt), desc(designTasks.number)).limit(pageSize).offset((page - 1) * pageSize)
  return { items, people, queueVersions: {}, page, pageCount }
}

export async function requireVisibleDesignTask(actor: DesignTaskActor, id: string, tx?: DesignTaskTransaction) {
  const query = (tx ?? db).select().from(designTasks).where(and(eq(designTasks.id, id), visibleTasks(actor)))
  const [task] = await (tx ? query.for("update") : query)
  if (!task) throw new DesignTaskError("Задача недоступна", 404)
  return task
}

export async function getDesignTaskDetail(actor: DesignTaskActor, id: string): Promise<DesignTaskDetail> {
  const { task, events, files } = await db.transaction(async (tx) => {
    const [task] = await tx.select({ ...designTaskSummaryFields, description: designTasks.description, version: designTasks.version })
      .from(designTasks).where(and(eq(designTasks.id, id), visibleTasks(actor)))
    if (!task) throw new DesignTaskError("Задача недоступна", 404)
    const events = await tx.select({ id: designTaskEvents.id, kind: designTaskEvents.kind, text: designTaskEvents.text,
      actorName: designTaskEvents.actorName, createdAt: designTaskEvents.createdAt }).from(designTaskEvents)
      .where(eq(designTaskEvents.taskId, id)).orderBy(asc(designTaskEvents.sequence))
    const files = await tx.select({ id: designTaskFiles.id, eventId: designTaskFiles.eventId, name: designTaskFiles.name, size: designTaskFiles.size })
      .from(designTaskFiles).innerJoin(designTaskEvents, eq(designTaskFiles.eventId, designTaskEvents.id))
      .where(eq(designTaskEvents.taskId, id)).orderBy(asc(designTaskFiles.name))
    return { task, events, files }
  }, { isolationLevel: "repeatable read", accessMode: "read only" })
  const byEvent = new Map<string, DesignTaskFile[]>()
  for (const { eventId, ...file } of files) {
    const prior = byEvent.get(eventId) ?? []
    prior.push(file)
    byEvent.set(eventId, prior)
  }
  await writeAuditLog({ userId: actor.userId, action: "design_task.view", resourceType: DESIGN_TASK_NOTIFICATION_ENTITY, resourceId: id })
  return { ...task, actions: designTaskActions(actor, task), events: events.map((event) => ({
    ...event, createdAt: event.createdAt.toISOString(), files: byEvent.get(event.id) ?? [],
  })) }
}

export async function getDesignTaskFile(actor: DesignTaskActor, taskId: string, fileId: string) {
  const [file] = await db.select({ name: designTaskFiles.name, objectKey: designTaskFiles.objectKey }).from(designTaskFiles)
    .innerJoin(designTaskEvents, eq(designTaskFiles.eventId, designTaskEvents.id))
    .innerJoin(designTasks, eq(designTaskEvents.taskId, designTasks.id))
    .where(and(eq(designTaskFiles.id, fileId), eq(designTasks.id, taskId), visibleTasks(actor)))
  if (!file) throw new DesignTaskError("Файл недоступен", 404)
  await writeAuditLog({ userId: actor.userId, action: "design_task.download", resourceType: DESIGN_TASK_NOTIFICATION_ENTITY, resourceId: taskId })
  return file
}
