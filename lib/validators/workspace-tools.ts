import { z } from "zod"
import { USER_ROLES } from "@/lib/auth/roles"
import { WORKSPACE_TOOL_DEPARTMENT_SCOPES, WORKSPACE_TOOL_IDS } from "@/lib/workspace/tools"

export const workspaceToolRoleSettingSchema = z.object({
  toolId: z.enum(WORKSPACE_TOOL_IDS),
  role: z.enum(USER_ROLES).refine((role) => role !== "admin", "Администратору всегда доступны все инструменты"),
  enabled: z.boolean(),
  departmentScope: z.enum(WORKSPACE_TOOL_DEPARTMENT_SCOPES).optional(),
  departmentIds: z.array(z.string().min(1).max(128)).max(1000).optional(),
}).strict().refine(({ departmentScope, departmentIds, enabled }) => {
  if (departmentScope === undefined) return departmentIds === undefined
  if (departmentScope === "selected") return !enabled || Boolean(departmentIds?.length)
  return !departmentIds?.length
}, "Выберите подразделения для доступа")
