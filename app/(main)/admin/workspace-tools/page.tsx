import Link from "next/link"
import { ArrowLeft, ChevronRight } from "lucide-react"
import { requireAdminSession } from "@/lib/auth/server-session"
import { WORKSPACE_TOOL_SETTINGS_PAGES } from "@/lib/workspace/tools"

export const metadata = { title: "Инструменты по ролям" }

export default async function WorkspaceToolsSettingsPage() {
  await requireAdminSession()

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-6">
      <Link href="/admin" className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Панель администратора
      </Link>
      <h1 className="text-3xl text-primary">Инструменты по ролям</h1>
      <ul className="space-y-3">
        {WORKSPACE_TOOL_SETTINGS_PAGES.map(({ id, title }) => (
          <li key={id}>
            <Link href={`/admin/workspace-tools/${id}`} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4 font-semibold text-primary hover:border-ring hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-ring">
              <span className="min-w-0 wrap-anywhere">{title}</span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
