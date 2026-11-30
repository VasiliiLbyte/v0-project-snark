import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { DesignTaskAccessForm } from "@/components/admin/design-task-access-form"
import { WorkspaceToolSettings } from "@/components/admin/workspace-tool-settings"
import { requireAdminSession } from "@/lib/auth/server-session"
import { getDesignTaskSettings, listDesignTaskAuthorOptions } from "@/lib/design-tasks/access"
import { getPortalRepositoryServer } from "@/lib/repositories/portal-repository.server"
import { getWorkspaceToolRoleSettings } from "@/lib/workspace/permissions"

export const metadata = { title: "Инструменты по ролям" }

export default async function WorkspaceToolsSettingsPage() {
  await requireAdminSession()
  const [settings, { items }, designSettings, people] = await Promise.all([
    getWorkspaceToolRoleSettings(),
    getPortalRepositoryServer().listAdminDepartments(),
    getDesignTaskSettings(),
    listDesignTaskAuthorOptions(),
  ])
  const departments = items.filter(({ isArchived }) => !isArchived)
    .map(({ id, name, parentName }) => ({ id, name, parentName }))

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-6">
      <Link href="/admin" className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Панель администратора
      </Link>
      <header>
        <h1 className="text-3xl text-primary">Инструменты по ролям</h1>
        <p className="mt-2 text-sm text-muted-foreground">Выберите подразделения, руководителям которых нужны инструменты ЦРП.</p>
      </header>
      <WorkspaceToolSettings initialSettings={settings} departments={departments} />
      <DesignTaskAccessForm initialSettings={designSettings} people={people} departments={departments} />
    </div>
  )
}
