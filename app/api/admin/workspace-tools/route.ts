import { NextRequest, NextResponse } from "next/server"
import { writeAuditLog } from "@/lib/audit/log"
import { AuthError, requireRole } from "@/lib/auth/request-auth"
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
      return NextResponse.json({ error: "Выберите инструмент и роль с настраиваемым доступом" }, { status: 400 })
    }
    await setWorkspaceToolRoleSetting(setting.data)
    await writeAuditLog({
      userId: auth.userId,
      action: "admin:workspace_tools:update_access",
      resourceType: "workspace_tool",
      resourceId: setting.data.toolId,
      metadata: JSON.stringify({ role: setting.data.role, enabled: setting.data.enabled }),
      statusCode: 200,
    })
    return NextResponse.json({ setting: setting.data })
  } catch (error) {
    return error instanceof AuthError
      ? NextResponse.json({ error: error.message }, { status: error.status })
      : NextResponse.json({ error: "Не удалось сохранить доступ к инструменту" }, { status: 500 })
  }
}
