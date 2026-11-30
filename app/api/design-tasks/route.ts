import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { requireDesignTaskActor } from "@/lib/design-tasks/access"
import { createDesignTask } from "@/lib/design-tasks/commands"
import { designTaskApiError, designTaskJson } from "@/lib/design-tasks/http"
import { listDesignTaskBoard } from "@/lib/design-tasks/read"
import { designTaskCreateSchema, designTaskQuerySchema } from "@/lib/validators/design-tasks"

export async function GET(request: NextRequest) {
  try {
    const actor = await requireDesignTaskActor(requireAuth(request).userId)
    const query = designTaskQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams))
    return designTaskJson(await listDesignTaskBoard(actor, query))
  } catch (error) {
    return designTaskApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    const input = designTaskCreateSchema.parse(await request.json().catch(() => null))
    const { item, created } = await createDesignTask(userId, input)
    return designTaskJson({ item }, created ? 201 : 200)
  } catch (error) {
    return designTaskApiError(error)
  }
}
