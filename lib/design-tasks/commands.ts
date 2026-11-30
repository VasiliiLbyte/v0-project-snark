import "server-only"
import { randomUUID } from "node:crypto"
import { and, asc, eq, inArray, max, sql } from "drizzle-orm"
import { db } from "@/lib/db/client"
import { auditLogs, designTaskEvents, designTaskFiles, designTaskQueues, designTasks } from "@/lib/db/schema"
import { requireDesignTaskActor, requireDesignTaskAssignee, requireDesignTaskAuthor, type DesignTaskActor, type DesignTaskTransaction } from "@/lib/design-tasks/access"
import { discardDesignTaskFiles, prepareDesignTaskFiles, type PreparedDesignTaskFile } from "@/lib/design-tasks/files"
import { designTaskActions, DesignTaskError, moveDesignTask } from "@/lib/design-tasks/policy"
import { requireVisibleDesignTask } from "@/lib/design-tasks/read"
import { insertNotification, publishNotification, type PortalNotification } from "@/lib/repositories/notifications.repository"
import type { DesignTaskChange, DesignTaskCreate, DesignTaskMove } from "@/lib/validators/design-tasks"
import { DESIGN_TASK_NOTIFICATION_ENTITY, designTaskActiveStatuses, type DesignTaskEventKind } from "@/types/design-tasks"

type Task = typeof designTasks.$inferSelect

function taskIdentity(task: Pick<Task, "id" | "number" | "version">) {
  return { id: task.id, number: task.number, version: task.version }
}

async function ensureQueue(tx: DesignTaskTransaction, assigneeId: string) {
  await tx.insert(designTaskQueues).values({ assigneeId }).onConflictDoNothing()
}

async function lockQueues(tx: DesignTaskTransaction, assigneeIds: (string | null)[]) {
  const ids = [...new Set(assigneeIds.filter((id): id is string => id !== null))]
  if (!ids.length) return []
  return tx.select().from(designTaskQueues).where(inArray(designTaskQueues.assigneeId, ids))
    .orderBy(designTaskQueues.assigneeId).for("update")
}

async function touchQueues(tx: DesignTaskTransaction, assigneeIds: (string | null)[]) {
  const ids = assigneeIds.filter((id): id is string => id !== null)
  if (!ids.length) return
  await tx.update(designTaskQueues).set({ version: sql`${designTaskQueues.version} + 1` })
    .where(inArray(designTaskQueues.assigneeId, ids))
}

async function nextPosition(tx: DesignTaskTransaction, assigneeId: string) {
  const [row] = await tx.select({ last: max(designTasks.queuePosition) }).from(designTasks).where(eq(designTasks.assigneeId, assigneeId))
  return (row?.last ?? 0) + 1
}

async function recordEvent(tx: DesignTaskTransaction, task: Task, actor: DesignTaskActor, event: {
  requestId: string; kind: DesignTaskEventKind; text?: string;
}, files: PreparedDesignTaskFile[] = []): Promise<PortalNotification[]> {
  const [activity] = await tx.insert(designTaskEvents).values({
    ...event, taskId: task.id, actorId: actor.userId, actorName: actor.name,
  }).returning({ id: designTaskEvents.id })
  if (files.length) await tx.insert(designTaskFiles).values(files.map(({ stagingKey: _stagingKey, ...file }) => ({ ...file, eventId: activity.id })))
  await tx.insert(auditLogs).values({ userId: actor.userId, action: `design_task.${event.kind}`, resourceType: DESIGN_TASK_NOTIFICATION_ENTITY, resourceId: task.id })

  const messages: Partial<Record<DesignTaskEventKind, string>> = {
    created: "Вам назначена задача конструкторам", reassign: "Вам назначена задача конструкторам",
    submit: "Результат отправлен на согласование", return: "Задача возвращена на доработку",
    approve: "Результат задачи принят", comment: "Новый комментарий к задаче конструкторам",
  }
  const title = messages[event.kind]
  const recipient = event.kind === "submit" || (event.kind === "comment" && task.assigneeId === actor.userId) ? task.authorId : task.assigneeId
  if (!title || !recipient || recipient === actor.userId) return []
  return [await insertNotification({
    userId: recipient, type: "design_task_update", title: `${title} № ${task.number}`,
    entityType: DESIGN_TASK_NOTIFICATION_ENTITY, entityId: task.id,
  }, tx)]
}

async function cleanupUnreferencedFiles(files: PreparedDesignTaskFile[]) {
  if (!files.length) return
  // Confirm that no committed timeline event references the copied object.
  const rows = await db.select({ id: designTaskFiles.id }).from(designTaskFiles)
    .where(inArray(designTaskFiles.id, files.map(({ id }) => id))).catch(() => null)
  if (!rows) return
  const retained = new Set(rows.map(({ id }) => id))
  await discardDesignTaskFiles(files.filter(({ id }) => !retained.has(id)).map(({ objectKey }) => objectKey)).catch(() => null)
}

async function findRequest(authorId: string, requestId: string, tx?: DesignTaskTransaction) {
  const [task] = await (tx ?? db).select({ id: designTasks.id, number: designTasks.number, version: designTasks.version })
    .from(designTasks).where(and(eq(designTasks.authorId, authorId), eq(designTasks.requestId, requestId)))
  return task
}

export async function createDesignTask(userId: string, input: DesignTaskCreate) {
  const actor = await requireDesignTaskActor(userId)
  requireDesignTaskAuthor(actor)
  const prior = await findRequest(userId, input.requestId)
  if (prior) return { item: prior, created: false }

  const id = randomUUID()
  let files: PreparedDesignTaskFile[]
  try {
    files = await prepareDesignTaskFiles({ userId, requestId: input.requestId }, id, input.files)
  } catch (error) {
    const saved = await findRequest(userId, input.requestId)
    if (saved) return { item: saved, created: false }
    throw error
  }
  const result = await db.transaction(async (tx) => {
    const current = await requireDesignTaskActor(userId, tx)
    requireDesignTaskAuthor(current)
    const assignee = await requireDesignTaskAssignee(tx, current, input.assigneeId)
    await ensureQueue(tx, assignee.id)
    await lockQueues(tx, [assignee.id])

    const [task] = await tx.insert(designTasks).values({
      id, requestId: input.requestId, title: input.title, description: input.description || null,
      dueDate: input.dueDate, authorId: userId, authorName: current.name, assigneeId: assignee.id, assigneeName: assignee.name,
      queuePosition: await nextPosition(tx, assignee.id),
    }).onConflictDoNothing({ target: [designTasks.authorId, designTasks.requestId] }).returning()
    if (!task) {
      const item = await findRequest(userId, input.requestId, tx)
      if (!item) throw new DesignTaskError("Повторите сохранение задачи", 409)
      return { item, created: false, notifications: [] }
    }
    await touchQueues(tx, [assignee.id])
    const notifications = await recordEvent(tx, task, current, { requestId: input.requestId, kind: "created" }, files)
    return { item: taskIdentity(task), created: true, notifications }
  }).catch(async (error: unknown) => {
    await cleanupUnreferencedFiles(files)
    throw error
  })

  if (result.created) await discardDesignTaskFiles(files.map(({ stagingKey }) => stagingKey)).catch(() => null)
  else await cleanupUnreferencedFiles(files)
  result.notifications.forEach(publishNotification)
  return { item: result.item, created: result.created }
}

export function assertDesignTaskAction(actor: DesignTaskActor, task: Task, action: DesignTaskChange["action"], version?: number) {
  if (version !== undefined && version !== task.version) throw new DesignTaskError("Карточка изменилась. Повторите действие", 409)
  if (!designTaskActions(actor, task).includes(action)) throw new DesignTaskError("Действие недоступно для этой задачи", 403)
}

async function isRepeated(taskId: string, actorId: string, input: DesignTaskChange, tx?: DesignTaskTransaction) {
  const [event] = await (tx ?? db).select({ actorId: designTaskEvents.actorId, kind: designTaskEvents.kind })
    .from(designTaskEvents).where(and(eq(designTaskEvents.taskId, taskId), eq(designTaskEvents.requestId, input.requestId)))
  if (!event) return false
  if (event.actorId !== actorId || event.kind !== input.action) throw new DesignTaskError("Повторите действие с новым запросом", 409)
  return true
}

const statusChanges = { start: "in_progress", submit: "in_review", return: "rework", approve: "completed" } as const

export async function changeDesignTask(userId: string, id: string, input: DesignTaskChange) {
  const actor = await requireDesignTaskActor(userId)
  const initial = await requireVisibleDesignTask(actor, id)
  if (await isRepeated(id, userId, input)) return taskIdentity(initial)
  const version = "version" in input ? input.version : undefined
  assertDesignTaskAction(actor, initial, input.action, version)
  let files: PreparedDesignTaskFile[] = []
  if (input.action === "submit") {
    try {
      files = await prepareDesignTaskFiles({ userId, requestId: input.requestId, taskId: id }, id, input.files)
    } catch (error) {
      if (await isRepeated(id, userId, input)) return taskIdentity(await requireVisibleDesignTask(await requireDesignTaskActor(userId), id))
      throw error
    }
  }

  const result = await db.transaction(async (tx) => {
    const current = await requireDesignTaskActor(userId, tx)
    const assignee = input.action === "reassign" ? await requireDesignTaskAssignee(tx, current, input.assigneeId) : null
    if (assignee) await ensureQueue(tx, assignee.id)
    const queues = [initial.assigneeId, assignee?.id ?? null]
    if (input.action !== "comment") await lockQueues(tx, queues)
    const task = await requireVisibleDesignTask(current, id, tx)
    if (await isRepeated(id, userId, input, tx)) return { task, recorded: false, notifications: [] }
    assertDesignTaskAction(current, task, input.action, version)
    if (input.action !== "comment" && task.assigneeId !== initial.assigneeId) {
      throw new DesignTaskError("Исполнитель изменился. Повторите действие", 409)
    }

    let updated = task
    let message = "text" in input ? input.text || undefined : undefined
    if (input.action !== "comment") {
      let values: Partial<typeof designTasks.$inferInsert>
      if (input.action === "reassign" && assignee) {
        if (assignee.id === task.assigneeId) throw new DesignTaskError("Выберите другого конструктора")
        values = { status: "assigned", assigneeId: assignee.id, assigneeName: assignee.name, queuePosition: await nextPosition(tx, assignee.id) }
        message = `${task.assigneeName} → ${assignee.name}`
      } else if (input.action !== "reassign") {
        values = { status: statusChanges[input.action], ...(input.action === "approve" && { queuePosition: null }) }
      } else {
        throw new DesignTaskError("Выберите конструктора")
      }
      ;[updated] = await tx.update(designTasks).set({ ...values, version: task.version + 1, updatedAt: new Date() })
        .where(eq(designTasks.id, id)).returning()
      await touchQueues(tx, queues)
    }
    const notifications = await recordEvent(tx, updated, current, { requestId: input.requestId, kind: input.action, text: message }, files)
    return { task: updated, recorded: true, notifications }
  }).catch(async (error: unknown) => {
    await cleanupUnreferencedFiles(files)
    throw error
  })

  if (result.recorded) await discardDesignTaskFiles(files.map(({ stagingKey }) => stagingKey)).catch(() => null)
  else await cleanupUnreferencedFiles(files)
  result.notifications.forEach(publishNotification)
  return taskIdentity(result.task)
}

export async function reorderDesignTask(userId: string, input: DesignTaskMove) {
  return db.transaction(async (tx) => {
    const actor = await requireDesignTaskActor(userId, tx)
    requireDesignTaskAuthor(actor)
    const [queue] = await lockQueues(tx, [input.assigneeId])
    if (!queue || queue.version !== input.queueVersion) throw new DesignTaskError("Очередь изменилась. Повторите перестановку", 409)
    const rows = await tx.select({ id: designTasks.id, position: designTasks.queuePosition }).from(designTasks)
      .where(and(eq(designTasks.assigneeId, input.assigneeId), inArray(designTasks.status, designTaskActiveStatuses)))
      .orderBy(asc(designTasks.queuePosition), asc(designTasks.number))
    const next = moveDesignTask(rows, input.id, input.beforeId)
    // Reuse active positions so tasks on review retain their place.
    const changes = next.flatMap((row, index) => row.position === rows[index].position ? [] : [{ id: row.id, position: rows[index].position }])
    if (!changes.length) return { queueVersion: queue.version }
    const positions = sql.join(changes.map(({ id, position }) => sql`when ${id}::uuid then ${position}::integer`), sql` `)
    await tx.update(designTasks).set({ queuePosition: sql`case ${designTasks.id} ${positions} end` })
      .where(inArray(designTasks.id, changes.map(({ id }) => id)))
    await touchQueues(tx, [input.assigneeId])
    await tx.insert(auditLogs).values({ userId, action: "design_task.reorder", resourceType: DESIGN_TASK_NOTIFICATION_ENTITY, resourceId: input.id })
    return { queueVersion: queue.version + 1 }
  })
}
