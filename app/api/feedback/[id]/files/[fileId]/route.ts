import { NextResponse, type NextRequest } from "next/server"
import { writeAuditLog } from "@/lib/audit/log"
import { requireAuth } from "@/lib/auth/request-auth"
import { hasAdminAccess } from "@/lib/auth/admin-access"
import { feedbackApiError, feedbackJson, feedbackPrivateHeaders } from "@/lib/feedback/api"
import { getFeedbackImageUrl } from "@/lib/feedback/image-storage"
import { readFeedbackFile } from "@/lib/repositories/feedback.repository"
import { feedbackIdSchema } from "@/lib/validators/feedback"

export async function GET(request: NextRequest, context: { params: Promise<{ id: string; fileId: string }> }) {
  try {
    const { userId, role } = requireAuth(request)
    const params = await context.params
    const id = feedbackIdSchema.parse(params.id)
    const fileId = feedbackIdSchema.parse(params.fileId)
    const scope = role === "admin" && await hasAdminAccess(userId) ? "admin" : "mine"
    const file = await readFeedbackFile({ userId, scope }, id, fileId)
    if (!file) return feedbackJson({ error: "Вложение не найдено" }, 404)

    const url = await getFeedbackImageUrl(file.objectKey, file.contentType)
    await writeAuditLog({ userId, action: "view", resourceType: "portal_feedback_file", resourceId: fileId })
    return NextResponse.redirect(url, { headers: feedbackPrivateHeaders })
  } catch (error) {
    return feedbackApiError(error)
  }
}
