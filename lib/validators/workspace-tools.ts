import { z } from "zod"
import { USER_ROLES } from "@/lib/auth/roles"
import { WORKSPACE_TOOL_IDS } from "@/lib/workspace/tools"

export const workspaceToolRoleSettingSchema = z.object({
  toolId: z.enum(WORKSPACE_TOOL_IDS),
  role: z.enum(USER_ROLES).refine((role) => role !== "admin", "Администратору всегда доступны все инструменты"),
  enabled: z.boolean(),
}).strict()
