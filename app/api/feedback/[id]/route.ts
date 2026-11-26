import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { feedbackApiError, feedbackJson } from "@/lib/feedback/api"
import { readFeedback } from "@/lib/repositories/feedback.repository"
import { feedbackIdSchema } from "@/lib/validators/feedback"

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { userId } = requireAuth(request)
    const id = feedbackIdSchema.parse((await context.params).id)
    const item = await readFeedback({ userId, scope: "mine" }, id)
    return item ? feedbackJson({ item }) : feedbackJson({ error: "Обращение не найдено" }, 404)
  } catch (error) {
    return feedbackApiError(error)
  }
}
