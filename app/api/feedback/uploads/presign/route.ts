import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { isMockDb } from "@/lib/config/mode"
import { feedbackApiError, feedbackJson } from "@/lib/feedback/api"
import { presignFeedbackUpload } from "@/lib/feedback/image-storage"
import { feedbackUploadSchema } from "@/lib/validators/feedback"

export async function POST(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    const input = feedbackUploadSchema.parse(await request.json().catch(() => null))
    if (isMockDb()) return feedbackJson({ error: "Обращения доступны на стенде с PostgreSQL" }, 503)
    return feedbackJson({ item: await presignFeedbackUpload(userId, input) })
  } catch (error) {
    return feedbackApiError(error)
  }
}
