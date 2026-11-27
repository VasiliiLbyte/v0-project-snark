import { NextRequest, NextResponse } from "next/server"
import { writeAuditLog } from "@/lib/audit/log"
import { AuthError, requireRole } from "@/lib/auth/request-auth"
import { getPortalRepositoryServer } from "@/lib/repositories/portal-repository.server"
import { workspaceToolRoleSettingSchema } from "@/lib/validators/workspace-tools"
import { getWorkspaceToolRoleSettings, setWorkspaceToolRoleSetting } from "@/lib/workspace/permissions"

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["admin"])
    return NextResponse.json({ settings: await getWorkspaceToolRoleSettings() }, {
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (error) {
    return error instanceof AuthError
      ? NextResponse.json({ error: error.message }, { status: error.status })
      : NextResponse.json({ error: "Не удалось загрузить настройки доступа" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireRole(request, ["admin"])
    const setting = workspaceToolRoleSettingSchema.safeParse(await request.json().catch(() => null))
    if (!setting.success) {
      return NextResponse.json({ error: "Проверьте роль и выбранные подразделения для доступа к инструменту" }, { status: 400 })
    }
    const { departmentScope, departmentIds, ...roleSetting } = setting.data
    const selectedIds = [...new Set(departmentIds)]
    if (departmentScope === "selected") {
      const { items } = await getPortalRepositoryServer().listAdminDepartments()
      const activeIds = new Set(items.filter(({ isArchived }) => !isArchived).map(({ id }) => id))
      if (selectedIds.some((id) => !activeIds.has(id))) {
        return NextResponse.json({ error: "Одно из подразделений уже недоступно. Обновите страницу." }, { status: 400 })
      }
    }
    const saved = await setWorkspaceToolRoleSetting({
      ...roleSetting,
      ...(departmentScope === undefined ? {} : { departmentScope, departmentIds: selectedIds }),
    })
    await writeAuditLog({
      userId: auth.userId,
      action: "admin:workspace_tools:update_access",
      resourceType: "workspace_tool",
      resourceId: setting.data.toolId,
      metadata: JSON.stringify({
        role: saved.role, enabled: saved.enabled, departmentScope: saved.departmentScope, departmentIds: saved.departmentIds,
      }),
      statusCode: 200,
    })
    return NextResponse.json({ setting: saved })
  } catch (error) {
    return error instanceof AuthError
      ? NextResponse.json({ error: error.message }, { status: error.status })
      : NextResponse.json({ error: "Не удалось сохранить доступ к инструменту" }, { status: 500 })
  }
}
