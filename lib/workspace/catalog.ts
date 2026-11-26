import "server-only"
import { countOpenShopRemarks } from "@/lib/repositories/shop-remarks.repository"
import { getShopRemarkActor } from "@/lib/shop-remarks/access"
import { SHOP_REMARKS_PATH, type ShopRemarkRole } from "@/types/shop-remarks"

interface WorkspaceToolAccess {
  context: string
  duties: string[]
  activeCount: number
}

export interface WorkspaceTool extends WorkspaceToolAccess {
  title: string
  href: string
}

interface WorkspaceToolDefinition {
  title: string
  href: string
  getAccess: (userId: string) => Promise<WorkspaceToolAccess | null>
}

const remarkDuties: Record<ShopRemarkRole, string> = {
  master: "Регистрация замечаний",
  coordinator: "Назначение исполнителей",
  technologist: "Отработка замечаний",
}

const workspaceTools: WorkspaceToolDefinition[] = [
  {
    title: "Замечания цеха",
    href: SHOP_REMARKS_PATH,
    async getAccess(userId) {
      const actor = await getShopRemarkActor(userId)
      if (!actor) return null

      return {
        context: actor.departmentName,
        duties: actor.roles.map((role) => remarkDuties[role]),
        activeCount: await countOpenShopRemarks(actor),
      }
    },
  },
]

export async function getWorkspaceTools(userId: string): Promise<WorkspaceTool[]> {
  const tools = await Promise.all(workspaceTools.map(async ({ title, href, getAccess }) => {
    const access = await getAccess(userId)
    return access ? { title, href, ...access } : null
  }))

  return tools.filter((tool) => tool !== null)
}
