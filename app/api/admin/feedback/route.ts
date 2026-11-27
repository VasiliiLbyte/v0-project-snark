import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/auth/request-auth"
import { feedbackApiError, feedbackJson } from "@/lib/feedback/api"
import { listFeedback } from "@/lib/repositories/feedback.repository"
import { feedbackQuerySchema } from "@/lib/validators/feedback"

export async function GET(request: NextRequest) {
  try {
    const { userId } = await requireRole(request, ["admin"])
    const query = feedbackQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams))
    return feedbackJson(await listFeedback({ userId, scope: "admin" }, query))
  } catch (error) {
    return feedbackApiError(error)
  }
}
