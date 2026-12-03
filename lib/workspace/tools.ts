import type { UserRole } from "@/types/auth"
import { DESIGN_TASKS_TITLE } from "@/types/design-tasks"
import { SHOP_REMARKS_PATH } from "@/types/shop-remarks"

export const WORKSPACE_TOOL_IDS = ["shop-remarks"] as const
export type WorkspaceToolId = (typeof WORKSPACE_TOOL_IDS)[number]

export const WORKSPACE_TOOL_DEPARTMENT_SCOPES = ["pilot", "selected", "all"] as const
export type WorkspaceToolDepartmentScope = (typeof WORKSPACE_TOOL_DEPARTMENT_SCOPES)[number]

export const WORKSPACE_TOOLS: Record<WorkspaceToolId, { title: string; href: string }> = {
  "shop-remarks": { title: "Замечания цеха", href: SHOP_REMARKS_PATH },
}

export const WORKSPACE_TOOL_SETTINGS_PAGES = [
  ...WORKSPACE_TOOL_IDS.map((id) => ({ id, title: WORKSPACE_TOOLS[id].title })),
  { id: "design-tasks" as const, title: DESIGN_TASKS_TITLE },
]

export interface WorkspaceToolRoleSetting {
  toolId: WorkspaceToolId
  role: UserRole
  enabled: boolean
  departmentScope: WorkspaceToolDepartmentScope
  departmentIds: string[]
}
