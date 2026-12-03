import "server-only"
import { randomUUID } from "node:crypto"
import { and, desc, eq, inArray } from "drizzle-orm"
import { writeAuditLog } from "@/lib/audit/log"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { portalFeedback, portalFeedbackEvents, portalFeedbackFiles, users } from "@/lib/db/schema"
import { FeedbackError } from "@/lib/feedback/error"
import { discardFeedbackObjects, prepareFeedbackFiles, type PreparedFeedbackFile } from "@/lib/feedback/image-storage"
import type { FeedbackCreateInput, FeedbackQuery, FeedbackUpdateInput } from "@/lib/validators/feedback"
import type { FeedbackPreviewItem } from "@/types/feedback"

export type FeedbackViewer = { userId: string; scope: "mine" | "admin" }
const previewColumns = {
  id: portalFeedback.id, number: portalFeedback.number, kind: portalFeedback.kind,
  description: portalFeedback.description, status: portalFeedback.status, createdAt: portalFeedback.createdAt,
}
const summaryColumns = {
  ...previewColumns,
  firstName: users.firstName, lastName: users.lastName,
}
const pageSize = 20

function ownerFilter(viewer: FeedbackViewer) {
  return viewer.scope === "mine" ? eq(portalFeedback.authorId, viewer.userId) : undefined
}

function checkDatabase() {
  if (isMockDb()) throw new FeedbackError("Обращения доступны на стенде с PostgreSQL", 503)
}

export async function listActiveFeedbackPreview(): Promise<FeedbackPreviewItem[]> {
  if (isMockDb()) return []
  return db.select(previewColumns).from(portalFeedback)
    .where(inArray(portalFeedback.status, ["new", "accepted", "in_work"]))
    .orderBy(desc(portalFeedback.number))
    .limit(5)
}

export async function listFeedback(viewer: FeedbackViewer, query: FeedbackQuery) {
  if (isMockDb()) return { items: [], hasNext: false }
  const rows = await db.select(summaryColumns).from(portalFeedback)
    .leftJoin(users, eq(users.id, portalFeedback.authorId))
    .where(and(ownerFilter(viewer),
      query.status ? eq(portalFeedback.status, query.status) : undefined,
      query.kind ? eq(portalFeedback.kind, query.kind) : undefined))
    .orderBy(desc(portalFeedback.number))
    .limit(pageSize + 1).offset((query.page - 1) * pageSize)
  return { items: rows.slice(0, pageSize), hasNext: rows.length > pageSize }
}

export async function readFeedback(viewer: FeedbackViewer, id: string) {
  if (isMockDb()) return null
  const [item] = await db.select({
    ...summaryColumns, pagePath: portalFeedback.pagePath, reply: portalFeedback.reply, version: portalFeedback.version,
  }).from(portalFeedback).leftJoin(users, eq(users.id, portalFeedback.authorId))
    .where(and(eq(portalFeedback.id, id), ownerFilter(viewer)))
  if (!item) return null

  const files = await db.select({ id: portalFeedbackFiles.id, kind: portalFeedbackFiles.kind }).from(portalFeedbackFiles)
    .where(eq(portalFeedbackFiles.feedbackId, id)).orderBy(portalFeedbackFiles.kind)
  const events = viewer.scope === "admin" ? await db.select({
    id: portalFeedbackEvents.id, createdAt: portalFeedbackEvents.createdAt, status: portalFeedbackEvents.status,
    replyChanged: portalFeedbackEvents.replyChanged, firstName: users.firstName, lastName: users.lastName,
  }).from(portalFeedbackEvents).leftJoin(users, eq(users.id, portalFeedbackEvents.actorId))
    .where(eq(portalFeedbackEvents.feedbackId, id)).orderBy(desc(portalFeedbackEvents.version)) : []

  await writeAuditLog({ userId: viewer.userId, action: "view", resourceType: "portal_feedback", resourceId: id })
  return { ...item, files, events }
}

export async function readFeedbackFile(viewer: FeedbackViewer, id: string, fileId: string) {
  if (isMockDb()) return null
  const [file] = await db.select({
    objectKey: portalFeedbackFiles.objectKey, contentType: portalFeedbackFiles.contentType,
  }).from(portalFeedbackFiles).innerJoin(portalFeedback, eq(portalFeedback.id, portalFeedbackFiles.feedbackId))
    .where(and(eq(portalFeedback.id, id), eq(portalFeedbackFiles.id, fileId), ownerFilter(viewer)))
  return file
}

async function discardUnreferenced(files: PreparedFeedbackFile[]) {
  if (!files.length) return
  const rows = await db.select({ id: portalFeedbackFiles.id }).from(portalFeedbackFiles)
    .where(inArray(portalFeedbackFiles.id, files.map(({ id }) => id))).catch(() => null)
  if (rows) {
    const retained = new Set(rows.map(({ id }) => id))
    await discardFeedbackObjects(files.filter(({ id }) => !retained.has(id)).map(({ objectKey }) => objectKey)).catch(() => null)
  }
}

export async function createFeedback(userId: string, input: FeedbackCreateInput) {
  checkDatabase()
  const lookup = and(eq(portalFeedback.authorId, userId), eq(portalFeedback.requestId, input.requestId))
  const columns = { id: portalFeedback.id, number: portalFeedback.number }
  const findExisting = () => db.select(columns).from(portalFeedback).where(lookup).then(([row]) => row)
  const existing = await findExisting()
  if (existing) return { item: existing, created: false }

  const id = randomUUID()
  let files: PreparedFeedbackFile[]
  try {
    files = await prepareFeedbackFiles(userId, id, input)
  } catch (error) {
    const committed = await findExisting()
    if (committed) return { item: committed, created: false }
    throw error
  }

  const result = await db.transaction(async (tx) => {
    const [item] = await tx.insert(portalFeedback).values({
      id, authorId: userId, requestId: input.requestId, kind: input.kind,
      description: input.description, pagePath: input.pagePath,
    }).onConflictDoNothing({ target: [portalFeedback.authorId, portalFeedback.requestId] }).returning(columns)
    if (!item) {
      const [prior] = await tx.select(columns).from(portalFeedback).where(lookup)
      return { item: prior, created: false }
    }
    if (files.length) {
      await tx.insert(portalFeedbackFiles).values(files.map(({ id: fileId, kind, contentType, objectKey }) => ({
        id: fileId, feedbackId: id, kind, contentType, objectKey,
      })))
    }
    await tx.insert(portalFeedbackEvents).values({ feedbackId: id, actorId: userId, version: 1, status: "new" })
    return { item, created: true }
  }).catch(async (error: unknown) => {
    await discardUnreferenced(files)
    throw error
  })

  await discardFeedbackObjects(files.map((file) => result.created ? file.stagingKey : file.objectKey)).catch(() => null)
  return result
}

export async function updateFeedback(userId: string, id: string, input: FeedbackUpdateInput) {
  checkDatabase()
  return db.transaction(async (tx) => {
    const match = eq(portalFeedback.id, id)
    const [current] = await tx.select().from(portalFeedback).where(match).for("update")
    if (!current) throw new FeedbackError("Обращение не найдено", 404)
    if (current.version !== input.version) {
      throw new FeedbackError("Обращение уже изменили. Откройте актуальную карточку перед сохранением.", 409)
    }

    const replyChanged = current.reply !== input.reply
    if (!replyChanged && current.status === input.status) return { version: current.version }

    const version = current.version + 1
    await tx.update(portalFeedback).set({ status: input.status, reply: input.reply, version }).where(match)
    await tx.insert(portalFeedbackEvents).values({
      feedbackId: id, actorId: userId, version, status: input.status, replyChanged,
    })
    return { version }
  })
}
