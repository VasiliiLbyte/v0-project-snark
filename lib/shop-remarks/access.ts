import "server-only"
import { and, eq, inArray, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { z } from "zod"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { departments, users } from "@/lib/db/schema"
import { workspaceToolIsAllowed } from "@/lib/workspace/permissions"
import type { ShopRemarkDepartment, ShopRemarkRole, ShopRemarkTechnologist } from "@/types/shop-remarks"

const uuidList = z.array(z.string().uuid()).min(1)
const pilotConfigSchema = z.object({
  departmentId: z.string().uuid(),
  masterIds: uuidList,
  coordinatorIds: uuidList,
  technologistIds: uuidList,
}).strict()

export interface ShopRemarkActor {
  id: string
  name: string
  departmentId: string
  departmentName: string
  roles: ShopRemarkRole[]
  coordinatorIds: string[]
  eligibleUsers: SQL
}

function readPilotConfig() {
  const raw = process.env.SHOP_REMARKS_PILOT_CONFIG
  if (!raw || isMockDb()) return null

  try {
    const result = pilotConfigSchema.safeParse(JSON.parse(raw))
    return result.success ? result.data : null
  } catch {
    return null
  }
}

export function shopRemarkPersonName(firstName: string, lastName: string): string {
  return `${lastName} ${firstName}`.trim()
}

export async function getShopRemarkActor(userId: string): Promise<ShopRemarkActor | null> {
  const config = readPilotConfig()
  if (!config) return null

  const pilotIds = [...new Set([...config.masterIds, ...config.coordinatorIds, ...config.technologistIds])]
  const pilotAudience = sql`${users.departmentId} = ${config.departmentId} or ${inArray(users.id, pilotIds)}`
  const eligibleUsers = workspaceToolIsAllowed("shop-remarks", pilotAudience)
  const [row] = await db.select({
    firstName: users.firstName,
    lastName: users.lastName,
    departmentName: departments.name,
  }).from(users)
    .innerJoin(departments, and(eq(departments.id, config.departmentId), eq(departments.isArchived, false)))
    .where(and(eq(users.id, userId), eligibleUsers))
  if (!row) return null

  return {
    id: userId,
    name: shopRemarkPersonName(row.firstName, row.lastName),
    roles: ["master", "coordinator", "technologist"],
    departmentId: config.departmentId,
    departmentName: row.departmentName,
    coordinatorIds: config.coordinatorIds,
    eligibleUsers,
  }
}

export async function listShopRemarkTechnologists(actor: ShopRemarkActor): Promise<ShopRemarkTechnologist[]> {
  if (!actor.roles.includes("coordinator") && !actor.roles.includes("master")) return []
  const rows = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, departmentId: users.departmentId })
    .from(users)
    .where(actor.eligibleUsers)
    .orderBy(users.lastName, users.firstName)
  return rows.map((row) => ({ id: row.id, name: shopRemarkPersonName(row.firstName, row.lastName), departmentId: row.departmentId }))
}

export async function listShopRemarkDepartments(): Promise<ShopRemarkDepartment[]> {
  const parent = alias(departments, "shop_remark_parent_department")
  return db.select({ id: departments.id, name: departments.name, parentName: parent.name })
    .from(departments)
    .leftJoin(parent, eq(parent.id, departments.parentId))
    .where(eq(departments.isArchived, false))
    .orderBy(departments.name, parent.name, departments.id)
}
