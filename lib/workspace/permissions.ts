import "server-only"
import { and, eq, notExists, or } from "drizzle-orm"
import { USER_ROLES } from "@/lib/auth/roles"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { users, workspaceToolRoleSettings } from "@/lib/db/schema"
import { WORKSPACE_TOOL_IDS, type WorkspaceToolId, type WorkspaceToolRoleSetting } from "@/lib/workspace/tools"

const mockSettings = new Map<string, boolean>()

export function workspaceToolIsAllowed(toolId: WorkspaceToolId) {
  return or(eq(users.role, "admin"), notExists(
    db.select({ toolId: workspaceToolRoleSettings.toolId }).from(workspaceToolRoleSettings).where(and(
      eq(workspaceToolRoleSettings.toolId, toolId),
      eq(workspaceToolRoleSettings.role, users.role),
      eq(workspaceToolRoleSettings.enabled, false),
    )),
  ))
}

export async function getWorkspaceToolRoleSettings(): Promise<WorkspaceToolRoleSetting[]> {
  const settings = isMockDb() ? mockSettings : new Map(
    (await db.select().from(workspaceToolRoleSettings)).map(({ toolId, role, enabled }) => [`${toolId}:${role}`, enabled]),
  )
  return WORKSPACE_TOOL_IDS.flatMap((toolId) => USER_ROLES.map((role) => ({
    toolId,
    role,
    enabled: role === "admin" || (settings.get(`${toolId}:${role}`) ?? true),
  })))
}

export async function setWorkspaceToolRoleSetting(setting: WorkspaceToolRoleSetting): Promise<void> {
  if (isMockDb()) {
    mockSettings.set(`${setting.toolId}:${setting.role}`, setting.enabled)
    return
  }
  await db.insert(workspaceToolRoleSettings).values(setting).onConflictDoUpdate({
    target: [workspaceToolRoleSettings.toolId, workspaceToolRoleSettings.role],
    set: { enabled: setting.enabled },
  })
}
