import "server-only"
import { and, eq, inArray } from "drizzle-orm"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { auditLogs, departments, designTaskSettings, employeeProfiles, users } from "@/lib/db/schema"
import { DesignTaskError } from "@/lib/design-tasks/policy"
import { formatFullName } from "@/lib/portal-data/format-name"
import { DESIGN_TASK_NOTIFICATION_ENTITY, type DesignTaskAccess, type DesignTaskPerson, type DesignTaskSettings } from "@/types/design-tasks"

export type DesignTaskTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
export interface DesignTaskActor extends DesignTaskAccess {
  name: string
  departmentIds: string[]
}

const settingsId = "workspace"
const closedSettings: DesignTaskSettings = { authorIds: [], departmentIds: [] }
const personFields = { id: users.id, firstName: users.firstName, lastName: users.lastName, middleName: employeeProfiles.middleName }
const activeSession = and(eq(users.isActive, true), eq(users.mustChangePassword, false))

function personName(row: { firstName: string; lastName: string; middleName: string | null }) {
  return formatFullName(row.lastName, row.firstName, row.middleName)
}

export async function getDesignTaskSettings(tx?: DesignTaskTransaction): Promise<DesignTaskSettings> {
  if (isMockDb()) return closedSettings
  const query = (tx ?? db).select({ authorIds: designTaskSettings.authorIds, departmentIds: designTaskSettings.departmentIds })
    .from(designTaskSettings).where(eq(designTaskSettings.id, settingsId))
  const [settings] = await (tx ? query.for("share") : query)
  return settings ?? closedSettings
}

export async function getDesignTaskActor(userId: string, tx?: DesignTaskTransaction): Promise<DesignTaskActor | null> {
  const settings = await getDesignTaskSettings(tx)
  if (!settings.authorIds.length && !settings.departmentIds.length) return null

  const reader = tx ?? db
  const people = reader.select({ ...personFields, departmentId: users.departmentId }).from(users)
    .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
    .where(and(eq(users.id, userId), activeSession))
  const [person] = await (tx ? people.for("share", { of: users }) : people)
  if (!person) return null

  const canAssign = settings.authorIds.includes(userId)
  let canExecute = false
  if (person.departmentId && settings.departmentIds.includes(person.departmentId)) {
    const query = reader.select({ id: departments.id }).from(departments)
      .where(and(eq(departments.id, person.departmentId), eq(departments.isArchived, false)))
    const [department] = await (tx ? query.for("share") : query)
    canExecute = Boolean(department)
  }
  return canAssign || canExecute ? { userId, name: personName(person), canAssign, canExecute, departmentIds: settings.departmentIds } : null
}

export async function requireDesignTaskActor(userId: string, tx?: DesignTaskTransaction): Promise<DesignTaskActor> {
  const actor = await getDesignTaskActor(userId, tx)
  if (!actor) throw new DesignTaskError("Нет доступа к задачам конструкторам", 403)
  return actor
}

export function requireDesignTaskAuthor(actor: DesignTaskActor): void {
  if (!actor.canAssign) throw new DesignTaskError("Действие доступно постановщику", 403)
}

export async function listDesignTaskPeople(actor: DesignTaskActor): Promise<DesignTaskPerson[]> {
  if (!actor.canAssign || !actor.departmentIds.length) return []
  const rows = await db.select({ ...personFields, department: departments.name }).from(users)
    .innerJoin(departments, eq(departments.id, users.departmentId))
    .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
    .where(and(activeSession, inArray(departments.id, actor.departmentIds), eq(departments.isArchived, false)))
    .orderBy(users.lastName, users.firstName, users.id)
  return rows.map((row) => ({ id: row.id, name: personName(row), department: row.department }))
}

export async function requireDesignTaskAssignee(tx: DesignTaskTransaction, actor: DesignTaskActor, id: string) {
  if (id === actor.userId) throw new DesignTaskError("Выберите другого сотрудника для исполнения задачи")
  const [row] = await tx.select(personFields).from(users)
    .innerJoin(departments, eq(departments.id, users.departmentId))
    .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
    .where(and(eq(users.id, id), activeSession, inArray(departments.id, actor.departmentIds), eq(departments.isArchived, false)))
    .for("share", { of: [users, departments] })
  if (!row) throw new DesignTaskError("Выберите доступного конструктора")
  return { id: row.id, name: personName(row) }
}

export async function listDesignTaskAuthorOptions(): Promise<DesignTaskPerson[]> {
  if (isMockDb()) return []
  const rows = await db.select({ ...personFields, department: departments.name }).from(users)
    .leftJoin(departments, eq(departments.id, users.departmentId))
    .leftJoin(employeeProfiles, eq(employeeProfiles.userId, users.id))
    .where(eq(users.isActive, true)).orderBy(users.lastName, users.firstName, users.id)
  return rows.map((row) => ({ id: row.id, name: personName(row), department: row.department }))
}

export async function saveDesignTaskSettings(userId: string, settings: DesignTaskSettings): Promise<DesignTaskSettings> {
  if (isMockDb()) throw new DesignTaskError("Настройка доступна на стенде с PostgreSQL", 503)
  return db.transaction(async (tx) => {
    await tx.insert(designTaskSettings).values({ id: settingsId, ...closedSettings }).onConflictDoNothing()
    await tx.select({ id: designTaskSettings.id }).from(designTaskSettings).where(eq(designTaskSettings.id, settingsId)).for("update")
    const people = settings.authorIds.length ? await tx.select({ id: users.id }).from(users)
      .where(and(inArray(users.id, settings.authorIds), eq(users.isActive, true))).for("share") : []
    const selected = settings.departmentIds.length ? await tx.select({ id: departments.id }).from(departments)
      .where(and(inArray(departments.id, settings.departmentIds), eq(departments.isArchived, false))).for("share") : []
    if (people.length !== settings.authorIds.length) throw new DesignTaskError("Выберите действующих постановщиков")
    if (selected.length !== settings.departmentIds.length) throw new DesignTaskError("Выберите действующие подразделения")
    await tx.update(designTaskSettings).set(settings).where(eq(designTaskSettings.id, settingsId))
    await tx.insert(auditLogs).values({ userId, action: "design_task.configure", resourceType: DESIGN_TASK_NOTIFICATION_ENTITY, statusCode: 200 })
    return settings
  })
}
