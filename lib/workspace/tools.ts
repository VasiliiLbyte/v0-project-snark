import type { UserRole } from "@/types/auth"
import { SHOP_REMARKS_PATH } from "@/types/shop-remarks"

export const WORKSPACE_TOOL_IDS = ["shop-remarks"] as const
export type WorkspaceToolId = (typeof WORKSPACE_TOOL_IDS)[number]

export const WORKSPACE_TOOLS: Record<WorkspaceToolId, { title: string; href: string }> = {
  "shop-remarks": { title: "Замечания цеха", href: SHOP_REMARKS_PATH },
}

export interface WorkspaceToolRoleSetting {
  toolId: WorkspaceToolId
  role: UserRole
  enabled: boolean
}
