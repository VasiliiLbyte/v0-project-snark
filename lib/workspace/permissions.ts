import "server-only"
import { and, eq, exists, sql, type SQL } from "drizzle-orm"
import { USER_ROLES } from "@/lib/auth/roles"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { departments, users, workspaceToolRoleSettings } from "@/lib/db/schema"
import { WORKSPACE_TOOL_IDS, type WorkspaceToolId, type WorkspaceToolRoleSetting } from "@/lib/workspace/tools"

type RoleSettingUpdate = Pick<WorkspaceToolRoleSetting, "toolId" | "role" | "enabled">
  & Partial<Pick<WorkspaceToolRoleSetting, "departmentScope" | "departmentIds">>

const mockSettings = new Map<string, WorkspaceToolRoleSetting>()
const defaultScope = { departmentScope: "pilot", departmentIds: [] } satisfies Pick<WorkspaceToolRoleSetting, "departmentScope" | "departmentIds">

export function workspaceToolIsAllowed(toolId: WorkspaceToolId, pilotAudience: SQL) {
  const selectedDepartment = db.select({ id: departments.id }).from(departments).where(and(
    eq(departments.id, users.departmentId),
    eq(departments.isArchived, false),
    sql`${departments.id} = any(${workspaceToolRoleSettings.departmentIds})`,
  ))
  const roleSetting = db.select({ allowed: sql<boolean>`
    ${workspaceToolRoleSettings.enabled} and case ${workspaceToolRoleSettings.departmentScope}
      when 'all' then true
      when 'selected' then ${exists(selectedDepartment)}
      else (${pilotAudience}) is true
    end
  ` }).from(workspaceToolRoleSettings).where(and(
    eq(workspaceToolRoleSettings.toolId, toolId),
    eq(workspaceToolRoleSettings.role, users.role),
  ))

  return sql<boolean>`
    ${users.isActive} and not ${users.mustChangePassword}
    and (${users.role} = 'admin' or coalesce((${roleSetting}), (${pilotAudience}) is true))
  `
}

export async function getWorkspaceToolRoleSettings(): Promise<WorkspaceToolRoleSetting[]> {
  const settings = isMockDb() ? mockSettings : new Map(
    (await db.select().from(workspaceToolRoleSettings)).map((setting) => [`${setting.toolId}:${setting.role}`, setting]),
  )
  return WORKSPACE_TOOL_IDS.flatMap((toolId) => USER_ROLES.map((role) => {
    const setting = settings.get(`${toolId}:${role}`)
    return {
      toolId,
      role,
      enabled: role === "admin" || (setting?.enabled ?? true),
      departmentScope: role === "admin" ? "all" : (setting?.departmentScope ?? defaultScope.departmentScope),
      departmentIds: role === "admin" ? [] : (setting?.departmentIds ?? defaultScope.departmentIds),
    }
  }))
}

export async function setWorkspaceToolRoleSetting({ toolId, role, ...changes }: RoleSettingUpdate): Promise<WorkspaceToolRoleSetting> {
  if (isMockDb()) {
    const key = `${toolId}:${role}`
    const setting = { toolId, role, ...defaultScope, ...mockSettings.get(key), ...changes }
    mockSettings.set(key, setting)
    return setting
  }
  const [setting] = await db.insert(workspaceToolRoleSettings).values({ toolId, role, ...changes }).onConflictDoUpdate({
    target: [workspaceToolRoleSettings.toolId, workspaceToolRoleSettings.role],
    set: changes,
  }).returning()
  return { ...setting, toolId }
}
