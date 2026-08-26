import { Dashboard } from "@/components/pages/dashboard"
import { getServerSession } from "@/lib/auth/server-session"
import { loadDashboardData } from "@/lib/portal-data/loaders"
import { loadDashboardStats } from "@/lib/portal-data/dashboard-stats"

export const dynamic = "force-dynamic"

export default async function DashboardPage() {
  const session = await getServerSession()
  const [data, stats] = await Promise.all([
    loadDashboardData(session?.userId),
    loadDashboardStats(),
  ])
  return <Dashboard data={data} stats={stats} />
}
