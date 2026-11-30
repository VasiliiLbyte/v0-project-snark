import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { reorderDesignTask } from "@/lib/design-tasks/commands"
import { designTaskApiError, designTaskJson } from "@/lib/design-tasks/http"
import { designTaskMoveSchema } from "@/lib/validators/design-tasks"

export async function POST(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    const input = designTaskMoveSchema.parse(await request.json().catch(() => null))
    return designTaskJson(await reorderDesignTask(userId, input))
  } catch (error) {
    return designTaskApiError(error)
  }
}
