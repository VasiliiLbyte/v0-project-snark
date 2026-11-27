import { KnowledgeEditorForm } from "@/components/admin/knowledge-editor-form"
import { requireAdminSession } from "@/lib/auth/server-session"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Новая статья базы знаний",
}

export default async function NewKnowledgeArticlePage() {
  await requireAdminSession()
  return <KnowledgeEditorForm />
}
