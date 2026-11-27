import "server-only"
import { and, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { departments, users } from "@/lib/db/schema"
import { workspaceToolIsAllowed } from "@/lib/workspace/permissions"
import type { ShopRemarkRole, ShopRemarkTechnologist } from "@/types/shop-remarks"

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
  technologistIds: string[]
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

  const roles: ShopRemarkRole[] = []
  if (config.masterIds.includes(userId)) roles.push("master")
  if (config.coordinatorIds.includes(userId)) roles.push("coordinator")
  if (config.technologistIds.includes(userId)) roles.push("technologist")
  const [row] = await db.select({
    firstName: users.firstName,
    lastName: users.lastName,
    role: users.role,
    userDepartmentId: users.departmentId,
    departmentName: departments.name,
  }).from(users)
    .innerJoin(departments, and(eq(departments.id, config.departmentId), eq(departments.isArchived, false)))
    .where(and(eq(users.id, userId), eq(users.isActive, true), eq(users.mustChangePassword, false),
      workspaceToolIsAllowed("shop-remarks")))
  if (!row) return null

  const departmentHead = row.role === "department_head" && row.userDepartmentId === config.departmentId
  const grantedRoles: ShopRemarkRole[] = row.role === "admin" || (roles.length === 0 && departmentHead)
    ? ["master", "coordinator", "technologist"]
    : roles
  if (grantedRoles.length === 0) return null

  return {
    id: userId,
    name: shopRemarkPersonName(row.firstName, row.lastName),
    roles: grantedRoles,
    departmentId: config.departmentId,
    departmentName: row.departmentName,
    coordinatorIds: config.coordinatorIds,
    technologistIds: (row.role === "admin" || departmentHead) && grantedRoles.includes("technologist")
      ? [...new Set([...config.technologistIds, userId])]
      : config.technologistIds,
  }
}

export async function listShopRemarkTechnologists(actor: ShopRemarkActor): Promise<ShopRemarkTechnologist[]> {
  if (!actor.roles.includes("coordinator") && !actor.roles.includes("master")) return []
  const rows = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(and(inArray(users.id, actor.technologistIds), eq(users.isActive, true), workspaceToolIsAllowed("shop-remarks")))
    .orderBy(users.lastName, users.firstName)
  return rows.map((row) => ({ id: row.id, name: shopRemarkPersonName(row.firstName, row.lastName) }))
}
