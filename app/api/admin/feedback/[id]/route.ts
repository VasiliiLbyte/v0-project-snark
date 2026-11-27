import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/auth/request-auth"
import { feedbackApiError, feedbackJson } from "@/lib/feedback/api"
import { readFeedback, updateFeedback } from "@/lib/repositories/feedback.repository"
import { feedbackIdSchema, feedbackUpdateSchema } from "@/lib/validators/feedback"

type Context = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  try {
    const { userId } = await requireRole(request, ["admin"])
    const id = feedbackIdSchema.parse((await context.params).id)
    const item = await readFeedback({ userId, scope: "admin" }, id)
    return item ? feedbackJson({ item }) : feedbackJson({ error: "Обращение не найдено" }, 404)
  } catch (error) {
    return feedbackApiError(error)
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const { userId } = await requireRole(request, ["admin"])
    const id = feedbackIdSchema.parse((await context.params).id)
    const input = feedbackUpdateSchema.parse(await request.json().catch(() => null))
    return feedbackJson({ item: await updateFeedback(userId, id, input) })
  } catch (error) {
    return feedbackApiError(error)
  }
}
