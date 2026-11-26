import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { feedbackApiError, feedbackJson } from "@/lib/feedback/api"
import { createFeedback, listFeedback } from "@/lib/repositories/feedback.repository"
import { feedbackCreateSchema, feedbackQuerySchema } from "@/lib/validators/feedback"

export async function GET(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    const query = feedbackQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams))
    return feedbackJson(await listFeedback({ userId, scope: "mine" }, query))
  } catch (error) {
    return feedbackApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    const input = feedbackCreateSchema.parse(await request.json().catch(() => null))
    const { item, created } = await createFeedback(userId, input)
    return feedbackJson({ item }, created ? 201 : 200)
  } catch (error) {
    return feedbackApiError(error)
  }
}
