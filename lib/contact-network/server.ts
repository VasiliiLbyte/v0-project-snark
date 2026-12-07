import "server-only"
import { and, desc, eq, exists, inArray, or, sql } from "drizzle-orm"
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
import { pages } from "./content"
import { album } from "./model"

const document = album.id
const scope = eq(grants.document, document)
const names = { last: users.lastName, first: users.firstName, middle: employeeProfiles.middleName }
function audit(userId: string, action: string, resourceId = document) {
  return { userId, action: "document." + action, resourceType: document, resourceId, statusCode: 200 }
}
export async function active(id: string) {
  if (isMockDb()) throw new AuthError("Альбом доступен на стенде с PostgreSQL", 503, "NO_DB")
  const [person] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, id), eq(users.isActive, true), eq(users.mustChangePassword, false)))
  if (!person) throw new AuthError("Нет доступа", 403, "FORBIDDEN")
}
export async function viewAlbum(userId: string) {
  await active(userId)
  await db.insert(auditLogs).values(audit(userId, "view"))
}
const recentReads = createReadWindow(10 * 60_000)
export async function readReview(userId: string) {
  return recentReads(document + ":" + userId, (shouldLog) => readForUser(userId, shouldLog))
}
async function readForUser(userId: string, shouldLog: (mode: string) => boolean) {
  await active(userId)
  return db.transaction(async (tx) => {
    const allowed = tx
      .select({ id: grants.userId })
      .from(grants)
      .where(and(scope, eq(grants.userId, userId)))
    const all = (await allowed).length > 0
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
      .leftJoin(departments, eq(departments.id, users.departmentId))
      .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
      .where(
        and(
          eq(remarks.document, document),
          eq(remarks.edition, album.edition),
          or(eq(remarks.authorId, userId), all ? exists(allowed) : undefined),
        ),
      )
      .orderBy(desc(remarks.createdAt), desc(remarks.id))
    const action = all ? "read_all" : "read_own"
    if (shouldLog(action)) await tx.insert(auditLogs).values(audit(userId, action))
    return {
      all,
      items: rows.map(({ last, first, middle, ...row }) => ({
        ...row,
        author: last && first ? formatFullName(last, first, middle) : "Удалённая учётная запись",
      })),
    }
  })
}
export async function addRemark(userId: string, body: unknown) {
  await active(userId)
  const input = remarkSchema(pages).parse(body)
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(remarks)
      .values({ ...input, document, authorId: userId })
      .returning({ id: remarks.id })
    await tx.insert(auditLogs).values({ ...audit(userId, "remark_create", row.id), statusCode: 201 })
    return row
  })
}
export async function settings(userId: string) {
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
    .where(and(scope, eq(users.isActive, true)))
  await db.insert(auditLogs).values(audit(userId, "access_read"))
  return {
    people: people.map(({ id, last, first, middle, department }) => ({
      id,
      name: formatFullName(last, first, middle),
      department,
    })),
    ids: selected.map((r) => r.id),
  }
}
export async function saveSettings(userId: string, body: unknown) {
  await active(userId)
  const { ids, previous: expected } = reviewersSchema.parse(body)
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${document}))`)
    const current = await tx
      .select({ id: grants.userId })
      .from(grants)
      .innerJoin(users, eq(users.id, grants.userId))
      .where(and(scope, eq(users.isActive, true)))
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
    const previous = await tx.delete(grants).where(scope).returning({ id: grants.userId })
    if (ids.length) await tx.insert(grants).values(ids.map((id) => ({ document, userId: id })))
    await tx.insert(auditLogs).values({
      ...audit(userId, "access_update"),
      metadata: JSON.stringify({ before: previous.map((r) => r.id), after: ids }),
    })
  })
  return { ids }
}
