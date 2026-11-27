import { AdminKnowledgeTable } from "@/components/admin/admin-knowledge-table"
import { requireAdminSession } from "@/lib/auth/server-session"
import { loadKnowledgeArticles } from "@/lib/portal-data/loaders"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "База знаний — Админ-панель",
}

export default async function AdminKnowledgePage() {
  await requireAdminSession()
  const data = await loadKnowledgeArticles({ limit: 100 }, true)
  return <AdminKnowledgeTable initial={data} />
}
