import "server-only"
import { randomUUID } from "node:crypto"
import { and, count, desc, eq, gte, ilike, inArray, lt, lte, or, sql } from "drizzle-orm"
import { writeAuditLog } from "@/lib/audit/log"
import { db } from "@/lib/db/client"
import { auditLogs, departments, shopRemarkEvents, shopRemarkResultFiles, shopRemarks, users } from "@/lib/db/schema"
import { insertNotification, publishNotification, type NotificationType } from "@/lib/repositories/notifications.repository"
import { listShopRemarkTechnologists, shopRemarkPersonName, type ShopRemarkActor } from "@/lib/shop-remarks/access"
import { shopRemarkChange, type ShopRemarkAssignee } from "@/lib/shop-remarks/changes"
import { discardShopRemarkFileObjects, prepareShopRemarkFiles, type PreparedShopRemarkFile } from "@/lib/shop-remarks/file-storage"
import {
  assertShopRemarkReceiptTime,
  assertShopRemarkCanRegister,
  canSeeShopRemarkRegister,
  isShopRemarkOverdue,
  shopRemarkActions,
  ShopRemarkError,
  shopRemarkMoscowNow,
  shopRemarkToday,
} from "@/lib/shop-remarks/policy"
import type { CreateShopRemarkInput, ShopRemarkActionInput, ShopRemarkListQuery } from "@/lib/validators/shop-remarks"
import {
  SHOP_REMARK_NOTIFICATION_ENTITY,
  SHOP_REMARK_NO_DEPARTMENT_LABEL,
  SHOP_REMARK_OPEN_STATUSES,
  type ShopRemarkAction,
  type ShopRemarkDetail,
  type ShopRemarkEventDetails,
  type ShopRemarkEventKind,
  type ShopRemarkFileStage,
  type ShopRemarkList,
  type ShopRemarkSummary,
} from "@/types/shop-remarks"

type RemarkRow = typeof shopRemarks.$inferSelect
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

function visibleRemarks(actor: ShopRemarkActor) {
  return and(
    eq(shopRemarks.departmentId, actor.departmentId),
    canSeeShopRemarkRegister(actor.roles) ? undefined : eq(shopRemarks.assigneeId, actor.id),
  )
}

const openRemarkFilter = inArray(shopRemarks.status, SHOP_REMARK_OPEN_STATUSES)

export async function countOpenShopRemarks(actor: ShopRemarkActor): Promise<number> {
  const [{ total }] = await db.select({ total: count() }).from(shopRemarks)
    .where(and(visibleRemarks(actor), openRemarkFilter))
  return total
}

function assertShopRemarkAction(
  actor: ShopRemarkActor, current: RemarkRow | undefined, action: ShopRemarkAction, version: number,
): asserts current is RemarkRow {
  if (!current) throw new ShopRemarkError("Замечание не найдено или доступ закрыт", 404)
  if (current.version !== version) {
    throw new ShopRemarkError("Замечание уже изменили. Обновите карточку перед сохранением", 409)
  }
  if (!shopRemarkActions(actor, current).includes(action)) {
    throw new ShopRemarkError("Действие недоступно для этой записи", 403)
  }
}

export async function assertShopRemarkCanResolve(actor: ShopRemarkActor, id: string, version: number) {
  const [current] = await db.select().from(shopRemarks).where(and(visibleRemarks(actor), eq(shopRemarks.id, id)))
  assertShopRemarkAction(actor, current, "resolve", version)
}

const visibleFileStage = or(eq(shopRemarkResultFiles.stage, "registration"), eq(shopRemarks.status, "resolved"))

export async function getShopRemarkFile(actor: ShopRemarkActor, id: string, fileId: string) {
  const [file] = await db.select({
    id: shopRemarkResultFiles.id, objectKey: shopRemarkResultFiles.objectKey,
    fileName: shopRemarkResultFiles.fileName, kind: shopRemarkResultFiles.kind, stage: shopRemarkResultFiles.stage,
  }).from(shopRemarkResultFiles)
    .innerJoin(shopRemarks, eq(shopRemarks.id, shopRemarkResultFiles.remarkId))
    .where(and(visibleRemarks(actor), visibleFileStage, eq(shopRemarks.id, id), eq(shopRemarkResultFiles.id, fileId)))
  if (!file) throw new ShopRemarkError("Вложение не найдено или доступ закрыт", 404)
  return file
}

const summaryFields = {
  id: shopRemarks.id,
  number: shopRemarks.number,
  article: shopRemarks.article,
  launch: shopRemarks.launch,
  category: shopRemarks.category,
  receivedDate: shopRemarks.receivedDate,
  receivedTime: shopRemarks.receivedTime,
  status: shopRemarks.status,
  assigneeId: shopRemarks.assigneeId,
  assigneeName: shopRemarks.assigneeName,
  plannedDate: shopRemarks.plannedDate,
  actualDate: shopRemarks.actualDate,
}

function summarize(
  row: Pick<RemarkRow, keyof typeof summaryFields | "description">,
  today: string,
): ShopRemarkSummary {
  return {
    id: row.id, number: row.number, article: row.article, launch: row.launch, description: row.description,
    category: row.category, receivedDate: row.receivedDate, status: row.status,
    receivedTime: row.receivedTime?.slice(0, 5) ?? null,
    assigneeName: row.assigneeId ? row.assigneeName : null, plannedDate: row.plannedDate, actualDate: row.actualDate,
    isOverdue: isShopRemarkOverdue(row.status, row.plannedDate, today),
    wasLate: row.status === "resolved" && !!row.actualDate && !!row.plannedDate && row.actualDate > row.plannedDate,
  }
}

function searchRemarks(q: string) {
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`
  const number = /^(?:№\s*)?(\d+)$/.exec(q)?.[1]
  const numberValue = number ? Number(number) : 0
  return or(
    numberValue > 0 && numberValue <= 2147483647 ? eq(shopRemarks.number, numberValue) : undefined,
    ilike(shopRemarks.article, pattern), ilike(shopRemarks.description, pattern),
  )
}

export async function listShopRemarks(actor: ShopRemarkActor, query: ShopRemarkListQuery): Promise<ShopRemarkList> {
  const today = shopRemarkToday()
  const scopes = {
    all: undefined, open: openRemarkFilter, overdue: and(openRemarkFilter, lt(shopRemarks.plannedDate, today)),
    new: eq(shopRemarks.status, "new"), in_progress: eq(shopRemarks.status, "in_progress"),
  }
  const filter = and(
    visibleRemarks(actor), scopes[query.scope], query.q ? searchRemarks(query.q) : undefined,
    query.category ? eq(shopRemarks.category, query.category) : undefined,
    query.assigneeId ? eq(shopRemarks.assigneeId, query.assigneeId) : undefined,
    query.from ? gte(shopRemarks.receivedDate, query.from) : undefined,
    query.to ? lte(shopRemarks.receivedDate, query.to) : undefined,
  )
  const [[{ total }], technologists] = await Promise.all([
    db.select({ total: count() }).from(shopRemarks).where(filter),
    listShopRemarkTechnologists(actor),
  ])
  const pageSize = 20
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / pageSize)))
  const rows = total === 0 ? [] : await db.select({
    ...summaryFields, description: sql<string>`left(${shopRemarks.description}, 220)`,
  }).from(shopRemarks).where(filter)
    .orderBy(desc(shopRemarks.receivedDate), sql`${shopRemarks.receivedTime} desc nulls last`, desc(shopRemarks.number))
    .limit(pageSize).offset((page - 1) * pageSize)

  return { items: rows.map((row) => summarize(row, today)), total, page, pageSize, technologists }
}

export async function getShopRemark(actor: ShopRemarkActor, id: string): Promise<ShopRemarkDetail | null> {
  const rows = await db.select({ remark: shopRemarks, event: shopRemarkEvents }).from(shopRemarks)
    .leftJoin(shopRemarkEvents, eq(shopRemarkEvents.remarkId, shopRemarks.id))
    .where(and(visibleRemarks(actor), eq(shopRemarks.id, id)))
    .orderBy(desc(shopRemarkEvents.version))
  const row = rows[0]?.remark
  if (!row) return null

  const files = await db.select({
    stage: shopRemarkResultFiles.stage,
    file: {
      id: shopRemarkResultFiles.id,
      kind: shopRemarkResultFiles.kind,
      fileName: shopRemarkResultFiles.fileName,
      revision: shopRemarkResultFiles.revision,
      sizeBytes: shopRemarkResultFiles.sizeBytes,
    },
  }).from(shopRemarkResultFiles)
    .innerJoin(shopRemarks, eq(shopRemarks.id, shopRemarkResultFiles.remarkId))
    .where(and(visibleRemarks(actor), visibleFileStage, eq(shopRemarks.id, id)))
    .orderBy(shopRemarkResultFiles.kind)

  await writeAuditLog({ userId: actor.id, action: "shop_remark.view", resourceType: "shop_remark", resourceId: row.id })
  return {
    ...summarize(row, shopRemarkToday()),
    version: row.version, departmentName: actor.departmentName, registeredByName: row.registeredByName,
    reporter: row.reporter, decision: row.decision, assigneeId: row.assigneeId,
    assigneeDepartmentId: row.assigneeDepartmentId, assigneeDepartmentName: row.assigneeDepartmentName,
    resolution: row.resolution, rejectionReason: row.rejectionReason, handoffDate: row.handoffDate, noticeNumber: row.noticeNumber,
    registrationFiles: files.flatMap(({ stage, file }) => stage === "registration" ? [file] : []),
    resultFiles: files.flatMap(({ stage, file }) => stage === "result" ? [file] : []),
    actions: shopRemarkActions(actor, row),
    history: rows.flatMap(({ event }) => event ? [{
      id: event.id, kind: event.kind, actorName: event.actorName, createdAt: event.createdAt.toISOString(), details: event.details,
    }] : []),
  }
}

async function recordChange(
  tx: Transaction, actor: ShopRemarkActor, row: RemarkRow, kind: ShopRemarkEventKind, details?: ShopRemarkEventDetails,
) {
  await tx.insert(shopRemarkEvents).values({
    remarkId: row.id, version: row.version, actorId: actor.id, actorName: actor.name, kind, details,
  })
  await tx.insert(auditLogs).values({
    userId: actor.id, action: `shop_remark.${kind}`, resourceType: "shop_remark", resourceId: row.id,
  })

  const titles = {
    create: ["shop_remark_created", `Новое замечание № ${row.number}`],
    assign: ["shop_remark_assigned", `Вам назначено замечание № ${row.number}`],
    reassign: ["shop_remark_assigned", `Вам переназначено замечание № ${row.number}`],
    change_due: ["shop_remark_due_changed", `Изменён срок замечания № ${row.number}`],
    start: ["shop_remark_started", `Замечание № ${row.number} принято в работу`],
    resolve: ["shop_remark_resolved", `Замечание № ${row.number} отработано`],
    reject: ["shop_remark_rejected", `Замечание № ${row.number} отклонено`],
    edit: null, handoff: null,
  } satisfies Record<ShopRemarkEventKind, [NotificationType, string] | null>
  const notification = titles[kind]
  if (!notification) return []

  const recipient = kind === "assign" || kind === "reassign" || kind === "change_due" ? row.assigneeId : row.registeredById
  const recipientIds = kind === "create" ? actor.coordinatorIds : recipient ? [recipient] : []
  if (!recipientIds.length) return []

  const recipients = await tx.select({ id: users.id }).from(users)
    .where(and(inArray(users.id, recipientIds), actor.eligibleUsers))
    .for("key share")
  const [type, title] = notification
  return Promise.all(recipients.map(({ id }) => insertNotification({
    userId: id, type, title, entityType: SHOP_REMARK_NOTIFICATION_ENTITY, entityId: row.id,
  }, tx)))
}

async function recordShopRemarkFiles(tx: Transaction, remarkId: string, stage: ShopRemarkFileStage, files: PreparedShopRemarkFile[]) {
  if (files.length) await tx.insert(shopRemarkResultFiles).values(files.map(({ id, kind, fileName, revision, sizeBytes, objectKey }) => ({
    id, remarkId, stage, kind, fileName, revision, sizeBytes, objectKey,
  })))
  return files.map(({ kind, fileName, revision }) => ({ kind, fileName, revision }))
}

async function discardUnreferencedFiles(files: PreparedShopRemarkFile[]) {
  if (!files.length) return
  // An uncertain commit may have stored the references. Remove only confirmed orphans.
  const persisted = await db.select({ id: shopRemarkResultFiles.id }).from(shopRemarkResultFiles)
    .where(inArray(shopRemarkResultFiles.id, files.map(({ id }) => id))).catch(() => null)
  if (persisted) {
    const orphans = files.filter(({ id }) => !persisted.some((file) => file.id === id))
    await discardShopRemarkFileObjects(orphans.map(({ objectKey }) => objectKey)).catch(() => null)
  }
}

export async function createShopRemark(actor: ShopRemarkActor, input: CreateShopRemarkInput) {
  assertShopRemarkCanRegister(actor.roles)
  const { registrationFiles = [], ...fields } = input
  const lookup = and(eq(shopRemarks.departmentId, actor.departmentId), eq(shopRemarks.registeredById, actor.id),
    eq(shopRemarks.requestId, input.requestId))
  const responseFields = { id: shopRemarks.id, number: shopRemarks.number, version: shopRemarks.version }
  const findExisting = () => db.select(responseFields).from(shopRemarks).where(lookup).then(([row]) => row)
  const existing = await findExisting()
  if (existing) return { ...existing, created: false }

  const receivedAt = shopRemarkMoscowNow()
  assertShopRemarkReceiptTime(receivedAt.date, input.receivedTime, receivedAt)

  const id = randomUUID()
  let files: PreparedShopRemarkFile[]
  try {
    files = await prepareShopRemarkFiles({ stage: "registration", actor, requestId: input.requestId }, id, registrationFiles)
  } catch (error) {
    const existing = await findExisting()
    if (existing) return { ...existing, created: false }
    throw error
  }

  const { row, created, notifications } = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(shopRemarks).values({
      ...fields, receivedDate: receivedAt.date, id, departmentId: actor.departmentId, registeredById: actor.id, registeredByName: actor.name,
    }).onConflictDoNothing({ target: [shopRemarks.departmentId, shopRemarks.registeredById, shopRemarks.requestId] }).returning()
    if (inserted) {
      const attached = await recordShopRemarkFiles(tx, id, "registration", files)
      const details = attached.length ? { registrationFiles: attached } : undefined
      return { row: inserted, created: true, notifications: await recordChange(tx, actor, inserted, "create", details) }
    }
    const [existing] = await tx.select(responseFields).from(shopRemarks).where(lookup)
    return { row: existing, created: false, notifications: [] }
  }).catch(async (error: unknown) => {
    await discardUnreferencedFiles(files)
    throw error
  })

  const unusedKeys = files.map((file) => created ? file.stagingKey : file.objectKey)
  await discardShopRemarkFileObjects(unusedKeys).catch(() => null)
  notifications.forEach(publishNotification)
  return { id: row.id, number: row.number, version: row.version, created }
}

export async function updateShopRemark(actor: ShopRemarkActor, id: string, input: ShopRemarkActionInput) {
  const submitted = input.action === "resolve" ? input.resultFiles ?? [] : []
  if (submitted.length) await assertShopRemarkCanResolve(actor, id, input.version)
  const files = await prepareShopRemarkFiles({ stage: "result", actor, remarkId: id, version: input.version }, id, submitted)

  const { row, notifications } = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(shopRemarks).where(and(visibleRemarks(actor), eq(shopRemarks.id, id)))
      .for("update")
    assertShopRemarkAction(actor, current, input.action, input.version)

    let assignment: ShopRemarkAssignee | undefined
    if (input.action === "assign") {
      const [assignee] = await tx.select({ firstName: users.firstName, lastName: users.lastName, departmentId: users.departmentId }).from(users)
        .where(and(eq(users.id, input.assigneeId), actor.eligibleUsers)).for("share")
      if (assignee) {
        let departmentName = SHOP_REMARK_NO_DEPARTMENT_LABEL
        if (assignee.departmentId) {
          const [department] = await tx.select({ name: departments.name }).from(departments)
            .where(and(eq(departments.id, assignee.departmentId), eq(departments.isArchived, false))).for("share")
          if (!department) throw new ShopRemarkError("Выберите действующее подразделение", 400, "assigneeDepartmentId")
          departmentName = department.name
        }
        assignment = {
          name: shopRemarkPersonName(assignee.firstName, assignee.lastName),
          departmentId: assignee.departmentId,
          departmentName,
        }
      }
    }

    const change = shopRemarkChange(current, input, shopRemarkMoscowNow(), assignment)
    const [updated] = await tx.update(shopRemarks).set({ ...change.values, version: current.version + 1 })
      .where(eq(shopRemarks.id, id)).returning()
    const attached = await recordShopRemarkFiles(tx, id, "result", files)
    const details = attached.length ? { ...change.details, resultFiles: attached } : change.details
    return { row: updated, notifications: await recordChange(tx, actor, updated, change.kind, details) }
  }).catch(async (error: unknown) => {
    await discardUnreferencedFiles(files)
    throw error
  })

  await discardShopRemarkFileObjects(files.map(({ stagingKey }) => stagingKey)).catch(() => null)
  notifications.forEach(publishNotification)
  return { id: row.id, version: row.version }
}
