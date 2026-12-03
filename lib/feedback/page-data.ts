import "server-only"
import { notFound, redirect } from "next/navigation"
import { hasAdminAccess } from "@/lib/auth/admin-access"
import { getServerSession, requireAdminSession, type ServerSession } from "@/lib/auth/server-session"
import { listActiveFeedbackPreview, listFeedback, readFeedback, type FeedbackViewer } from "@/lib/repositories/feedback.repository"
import { feedbackIdSchema, feedbackQuerySchema } from "@/lib/validators/feedback"

type Params = Record<string, string | string[] | undefined>

async function pageViewer(scope: FeedbackViewer["scope"]): Promise<FeedbackViewer> {
  const session = scope === "admin" ? await requireAdminSession() : await getServerSession()
  if (!session) redirect("/login")
  return { userId: session.userId, scope }
}

export async function loadActiveFeedbackPreview(session: ServerSession) {
  if (session.role !== "admin" || !(await hasAdminAccess(session.userId))) return null
  return listActiveFeedbackPreview()
}

export async function loadFeedbackList(scope: FeedbackViewer["scope"], params: Params) {
  const viewer = await pageViewer(scope)
  const result = feedbackQuerySchema.safeParse(params)
  const query = result.success ? result.data : { page: 1 }
  return { ...await listFeedback(viewer, query), query }
}

export async function loadFeedbackDetail(scope: FeedbackViewer["scope"], inputId: string) {
  const viewer = await pageViewer(scope)
  const id = feedbackIdSchema.safeParse(inputId)
  if (!id.success) notFound()
  const item = await readFeedback(viewer, id.data)
  if (!item) notFound()
  return item
}
