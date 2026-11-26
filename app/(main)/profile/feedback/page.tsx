import { FeedbackList } from "@/components/feedback/feedback-list"
import { loadFeedbackList } from "@/lib/feedback/page-data"

export const metadata = { title: "Мои обращения" }

export default async function MyFeedbackPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <FeedbackList {...await loadFeedbackList("mine", await searchParams)} admin={false} />
}
