import { redirect } from "next/navigation"
import { Dashboard } from "@/components/pages/dashboard"
import { getServerSession } from "@/lib/auth/server-session"
import { loadActiveFeedbackPreview } from "@/lib/feedback/page-data"
import { loadContactsData, loadNewsData } from "@/lib/portal-data/loaders"
import { getWorkspaceTools } from "@/lib/workspace/catalog"

export const dynamic = "force-dynamic"
const colleaguesPreviewLimit = 5

export default async function DashboardPage() {
  const session = await getServerSession()
  if (!session) redirect("/login")

  const [news, colleagues, tools, activeFeedback] = await Promise.all([
    loadNewsData({ page: 1, limit: 5 }),
    loadContactsData({ page: 1, limit: colleaguesPreviewLimit }),
    getWorkspaceTools(session),
    loadActiveFeedbackPreview(session),
  ])
  return <Dashboard news={news.items} colleagues={colleagues.employees.slice(0, colleaguesPreviewLimit)} tools={tools} activeFeedback={activeFeedback} />
}
