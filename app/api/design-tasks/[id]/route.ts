import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { requireDesignTaskActor } from "@/lib/design-tasks/access"
import { changeDesignTask } from "@/lib/design-tasks/commands"
import { designTaskApiError, designTaskJson } from "@/lib/design-tasks/http"
import { getDesignTaskDetail } from "@/lib/design-tasks/read"
import { designTaskActionSchema, designTaskIdSchema } from "@/lib/validators/design-tasks"

type Context = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  try {
    const actor = await requireDesignTaskActor(requireAuth(request).userId)
    const id = designTaskIdSchema.parse((await context.params).id)
    return designTaskJson({ item: await getDesignTaskDetail(actor, id) })
  } catch (error) {
    return designTaskApiError(error)
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const { userId } = requireAuth(request)
    const id = designTaskIdSchema.parse((await context.params).id)
    const input = designTaskActionSchema.parse(await request.json().catch(() => null))
    return designTaskJson({ item: await changeDesignTask(userId, id, input) })
  } catch (error) {
    return designTaskApiError(error)
  }
}
