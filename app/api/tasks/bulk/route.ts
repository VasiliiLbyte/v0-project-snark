import { NextRequest, NextResponse } from "next/server"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { writeAuditLog } from "@/lib/audit/log"
import { bulkUpdateTasks } from "@/lib/repositories/tasks.repository"
import { apiErrorSchema, taskBulkUpdateSchema } from "@/lib/validators/portal"

export async function POST(request: NextRequest) {
  try {
    const auth = requireAuth(request)
    const body = await request.json()
    const parsed = taskBulkUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректные данные массового обновления", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }

    const result = await bulkUpdateTasks(parsed.data.ids, parsed.data.patch, auth.userId, auth.role)
    await writeAuditLog({
      userId: auth.userId,
      action: "user:tasks:bulk_update",
      resourceType: "tasks",
      resourceId: parsed.data.ids.join(","),
      statusCode: 200,
    })
    return NextResponse.json({ ok: true, updated: result.updated })
  } catch (error) {
    const known = error as Partial<AuthError>
    const message = error instanceof Error ? error.message : "Не удалось обновить задачи"
    const status =
      known.status ?? (message.includes("не найдена") ? 404 : message.includes("прав") ? 403 : 500)
    return NextResponse.json(
      apiErrorSchema.parse({
        error: status === 500 ? message : (known.message ?? message),
        code:
          status === 404
            ? "NOT_FOUND"
            : status === 403
              ? "FORBIDDEN"
              : status === 500
                ? "INTERNAL_ERROR"
                : (known.code ?? "AUTH_ERROR"),
      }),
      { status }
    )
  }
}
