import "server-only"
import { notFound, redirect } from "next/navigation"
import { getServerSession } from "@/lib/auth/server-session"
import { listFeedback, readFeedback, type FeedbackViewer } from "@/lib/repositories/feedback.repository"
import { feedbackIdSchema, feedbackQuerySchema } from "@/lib/validators/feedback"

type Params = Record<string, string | string[] | undefined>

async function pageViewer(scope: FeedbackViewer["scope"]): Promise<FeedbackViewer> {
  const session = await getServerSession()
  if (!session) redirect("/login")
  if (scope === "admin" && session.role !== "admin") redirect("/forbidden")
  return { userId: session.userId, scope }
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
