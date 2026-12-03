import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { DesignTaskAccessForm } from "@/components/admin/design-task-access-form"
import { WorkspaceToolSettings } from "@/components/admin/workspace-tool-settings"
import { requireAdminSession } from "@/lib/auth/server-session"
import { getDesignTaskSettings, listDesignTaskAuthorOptions } from "@/lib/design-tasks/access"
import { getPortalRepositoryServer } from "@/lib/repositories/portal-repository.server"
import { getWorkspaceToolRoleSettings } from "@/lib/workspace/permissions"
import { WORKSPACE_TOOL_SETTINGS_PAGES } from "@/lib/workspace/tools"

type ToolPageProps = { params: Promise<{ toolId: string }> }

export async function generateMetadata({ params }: ToolPageProps) {
  const { toolId } = await params
  const tool = WORKSPACE_TOOL_SETTINGS_PAGES.find(({ id }) => id === toolId)
  return { title: tool?.title ?? "Инструменты по ролям" }
}

export default async function WorkspaceToolSettingsPage({ params }: ToolPageProps) {
  await requireAdminSession()
  const { toolId } = await params
  const tool = WORKSPACE_TOOL_SETTINGS_PAGES.find(({ id }) => id === toolId)
  if (!tool) notFound()

  const departmentsRequest = getPortalRepositoryServer().listAdminDepartments().then(({ items }) =>
    items.filter(({ isArchived }) => !isArchived).map(({ id, name, parentName }) => ({ id, name, parentName })),
  )

  let settingsForm
  if (tool.id === "design-tasks") {
    const [departments, settings, people] = await Promise.all([
      departmentsRequest, getDesignTaskSettings(), listDesignTaskAuthorOptions(),
    ])
    settingsForm = <DesignTaskAccessForm initialSettings={settings} people={people} departments={departments} />
  } else {
    const [departments, settings] = await Promise.all([departmentsRequest, getWorkspaceToolRoleSettings()])
    settingsForm = <WorkspaceToolSettings initialSettings={settings.filter((setting) => setting.toolId === tool.id)} departments={departments} />
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-6">
      <Link href="/admin/workspace-tools" className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Инструменты по ролям
      </Link>
      <h1 className="text-3xl text-primary">{tool.title}</h1>
      {settingsForm}
    </div>
  )
}
