import { NextRequest, NextResponse } from "next/server"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { writeAuditLog } from "@/lib/audit/log"
import { reorderTasks } from "@/lib/repositories/tasks.repository"
import { apiErrorSchema, taskReorderSchema } from "@/lib/validators/portal"

export async function POST(request: NextRequest) {
  try {
    const auth = requireAuth(request)
    const body = await request.json()
    const parsed = taskReorderSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректные данные порядка", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }

    const result = await reorderTasks(parsed.data.items, auth.userId, auth.role)
    await writeAuditLog({
      userId: auth.userId,
      action: "user:tasks:reorder",
      resourceType: "tasks",
      resourceId: parsed.data.items.map((item) => item.id).join(","),
      statusCode: 200,
    })
    return NextResponse.json({ ok: true, updated: result.updated })
  } catch (error) {
    const known = error as Partial<AuthError>
    const message = error instanceof Error ? error.message : "Не удалось обновить порядок"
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
