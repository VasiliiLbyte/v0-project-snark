import "server-only"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { createReadWindow } from "@/lib/audit/read-window"
import { AuthError } from "@/lib/auth/request-auth"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import {
  users,
  departments,
  employeeProfiles,
  auditLogs,
  documentRemarks as remarks,
  documentReviewers as grants,
} from "@/lib/db/schema"
import { formatFullName } from "@/lib/portal-data/format-name"
import { remarkSchema, reviewersSchema } from "@/lib/validators/document-remarks"
import type { DocumentContent } from "./content"
import { buildExport } from "./export"

const scope = (document: string) => eq(grants.document, document)
const names = { last: users.lastName, first: users.firstName, middle: employeeProfiles.middleName }
function audit(document: string, userId: string, action: string, resourceId = document) {
  return { userId, action: "document." + action, resourceType: document, resourceId, statusCode: 200 }
}
function requireDatabase() {
  if (isMockDb()) throw new AuthError("Документ доступен на стенде с PostgreSQL", 503, "NO_DB")
}
function activeUser(id: string) {
  return and(eq(users.id, id), eq(users.isActive, true), eq(users.mustChangePassword, false))
}
export async function active(id: string) {
  requireDatabase()
  const [person] = await db.select({ id: users.id }).from(users).where(activeUser(id))
  if (!person) throw new AuthError("Нет доступа", 403, "FORBIDDEN")
}
export async function viewAlbum(document: string, userId: string) {
  await active(userId)
  await db.insert(auditLogs).values(audit(document, userId, "view"))
}
const recentReads = createReadWindow(10 * 60_000)
export async function readReview(source: DocumentContent, userId: string) {
  const document = source.doc.id
  return recentReads(document + ":" + userId, (shouldLog) => readForUser(source, userId, shouldLog))
}
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Hold the grant and active account through selection and audit, including concurrent revocation.
async function selectReview(tx: Transaction, source: DocumentContent, userId: string, requireAll: boolean) {
  const { doc: album } = source
  const document = album.id
  const [person] = await tx.select({ id: users.id }).from(users).where(activeUser(userId)).for("share")
  if (!person) throw new AuthError("Нет доступа", 403, "FORBIDDEN")
  const [grant] = await tx
    .select({ id: grants.userId })
    .from(grants)
    .where(and(scope(document), eq(grants.userId, userId)))
    .for("share")
  const all = Boolean(grant)
  if (requireAll && !all) throw new AuthError("Для выгрузки нужно право просмотра всех замечаний", 403, "FORBIDDEN")
  const rows = await tx
    .select({
      id: remarks.id,
      authorId: remarks.authorId,
      department: departments.name,
      page: remarks.page,
      point: remarks.point,
      kind: remarks.kind,
      message: remarks.message,
      createdAt: remarks.createdAt,
      ...names,
    })
    .from(remarks)
    .leftJoin(users, eq(users.id, remarks.authorId))
    .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
    .leftJoin(departments, eq(departments.id, users.departmentId))
    .where(
      and(
        eq(remarks.document, document),
        eq(remarks.edition, album.edition),
        all ? undefined : eq(remarks.authorId, userId),
      ),
    )
    .orderBy(desc(remarks.createdAt), desc(remarks.id))
  return {
    all,
    items: rows.map(({ last, first, middle, ...row }) => ({
      ...row,
      author: last && first ? formatFullName(last, first, middle) : "Удалённая учётная запись",
    })),
  }
}

async function readForUser(source: DocumentContent, userId: string, shouldLog: (mode: string) => boolean) {
  const document = source.doc.id
  requireDatabase()
  return db.transaction(async (tx) => {
    const review = await selectReview(tx, source, userId, false)
    const action = review.all ? "read_all" : "read_own"
    if (shouldLog(action)) await tx.insert(auditLogs).values(audit(document, userId, action))
    return review
  })
}

export async function exportReview(source: DocumentContent, userId: string, origin: string) {
  const { doc: album, pages } = source
  const document = album.id
  requireDatabase()
  return db.transaction(async (tx) => {
    const { items } = await selectReview(tx, source, userId, true)
    const { filename, data } = buildExport(pages, items, origin, new Date(), album)
    const body = JSON.stringify(data, null, 2) + "\n"
    await tx.insert(auditLogs).values({
      ...audit(document, userId, "remarks_export"),
      metadata: JSON.stringify({ edition: album.edition, count: data.count }),
    })
    return { filename, body }
  })
}
export async function addRemark(source: DocumentContent, userId: string, body: unknown) {
  const document = source.doc.id
  await active(userId)
  const { edition, page, point, kind, message } = remarkSchema(source.pages, source.doc).parse(body)
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(remarks)
      .values({ edition, page, point, kind, message, document, authorId: userId })
      .returning({ id: remarks.id })
    await tx.insert(auditLogs).values({ ...audit(document, userId, "remark_create", row.id), statusCode: 201 })
    return row
  })
}
export async function settings(document: string, userId: string) {
  await active(userId)
  const people = await db
    .select({ id: users.id, ...names, department: departments.name })
    .from(users)
    .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
    .leftJoin(departments, eq(departments.id, users.departmentId))
    .where(eq(users.isActive, true))
    .orderBy(users.lastName, users.firstName)
  const selected = await db
    .select({ id: grants.userId })
    .from(grants)
    .innerJoin(users, eq(users.id, grants.userId))
    .where(and(scope(document), eq(users.isActive, true)))
  await db.insert(auditLogs).values(audit(document, userId, "access_read"))
  return {
    people: people.map(({ id, last, first, middle, department }) => ({
      id,
      name: formatFullName(last, first, middle),
      department,
    })),
    ids: selected.map((r) => r.id),
  }
}
export async function saveSettings(document: string, userId: string, body: unknown) {
  await active(userId)
  const { ids, previous: expected } = reviewersSchema.parse(body)
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${document}))`)
    const current = await tx
      .select({ id: grants.userId })
      .from(grants)
      .innerJoin(users, eq(users.id, grants.userId))
      .where(and(scope(document), eq(users.isActive, true)))
    if (current.length !== expected.length || current.some((row) => !expected.includes(row.id)))
      throw new AuthError("Список изменился. Обновите страницу и выберите сотрудников заново.", 409, "STALE")
    const valid = ids.length
      ? await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.isActive, true), inArray(users.id, ids)))
          .for("share")
      : []
    if (valid.length !== ids.length) throw new AuthError("Выберите действующих сотрудников", 400, "INVALID_USER")
    const previous = await tx.delete(grants).where(scope(document)).returning({ id: grants.userId })
    if (ids.length) await tx.insert(grants).values(ids.map((id) => ({ document, userId: id })))
    await tx.insert(auditLogs).values({
      ...audit(document, userId, "access_update"),
      metadata: JSON.stringify({ before: previous.map((r) => r.id), after: ids }),
    })
  })
  return { ids }
}
