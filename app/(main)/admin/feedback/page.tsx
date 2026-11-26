import { FeedbackList } from "@/components/feedback/feedback-list"
import { loadFeedbackList } from "@/lib/feedback/page-data"

export const metadata = { title: "Замечания и предложения" }

export default async function FeedbackAdminPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <FeedbackList {...await loadFeedbackList("admin", await searchParams)} admin />
}
