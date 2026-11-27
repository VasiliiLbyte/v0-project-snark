import "server-only"
import { hasAdminAccess } from "@/lib/auth/admin-access"
import type { ServerSession } from "@/lib/auth/server-session"
import { countOpenShopRemarks } from "@/lib/repositories/shop-remarks.repository"
import { getShopRemarkActor } from "@/lib/shop-remarks/access"
import { WORKSPACE_TOOL_IDS, WORKSPACE_TOOLS, type WorkspaceToolId } from "@/lib/workspace/tools"
import type { ShopRemarkRole } from "@/types/shop-remarks"

interface WorkspaceToolAccess {
  context: string
  duties: string[]
  activeCount: number | null
}

export interface WorkspaceTool extends WorkspaceToolAccess {
  title: string
  href: string
}

const remarkDuties: Record<ShopRemarkRole, string> = {
  master: "Регистрация замечаний",
  coordinator: "Назначение исполнителей",
  technologist: "Отработка замечаний",
}

const toolAccess: Record<WorkspaceToolId, (userId: string) => Promise<WorkspaceToolAccess | null>> = {
  async "shop-remarks"(userId) {
    const actor = await getShopRemarkActor(userId)
    if (!actor) return null

    return {
      context: actor.departmentName,
      duties: actor.roles.map((role) => remarkDuties[role]),
      activeCount: await countOpenShopRemarks(actor),
    }
  },
}

export async function getWorkspaceTools(session: ServerSession): Promise<WorkspaceTool[]> {
  const tools = await Promise.all(WORKSPACE_TOOL_IDS.map(async (id) => ({
    ...WORKSPACE_TOOLS[id],
    access: await toolAccess[id](session.userId),
  })))
  const showUnconfigured = session.role === "admin" && tools.some(({ access }) => !access)
    && await hasAdminAccess(session.userId)

  return tools.flatMap(({ access, ...tool }) => {
    if (access) return [{ ...tool, ...access }]
    return showUnconfigured ? [{ ...tool, context: "Ожидает настройки", duties: [], activeCount: null }] : []
  })
}
