import { FeedbackDetail } from "@/components/feedback/feedback-detail"
import { loadFeedbackDetail } from "@/lib/feedback/page-data"

export const metadata = { title: "Обращение" }

export default async function MyFeedbackDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <FeedbackDetail item={await loadFeedbackDetail("mine", id)} admin={false} />
}
