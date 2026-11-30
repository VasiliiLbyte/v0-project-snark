import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { requireDesignTaskActor, requireDesignTaskAuthor } from "@/lib/design-tasks/access"
import { assertDesignTaskAction } from "@/lib/design-tasks/commands"
import { presignDesignTaskFile } from "@/lib/design-tasks/files"
import { designTaskApiError, designTaskJson } from "@/lib/design-tasks/http"
import { requireVisibleDesignTask } from "@/lib/design-tasks/read"
import { designTaskUploadSchema } from "@/lib/validators/design-tasks"

export async function POST(request: NextRequest) {
  try {
    const actor = await requireDesignTaskActor(requireAuth(request).userId)
    const input = designTaskUploadSchema.parse(await request.json().catch(() => null))
    if (input.taskId) assertDesignTaskAction(actor, await requireVisibleDesignTask(actor, input.taskId), "submit", input.version)
    else requireDesignTaskAuthor(actor)
    return designTaskJson(await presignDesignTaskFile({ userId: actor.userId, requestId: input.requestId, taskId: input.taskId }, input.size))
  } catch (error) {
    return designTaskApiError(error)
  }
}
