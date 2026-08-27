import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { setMessagePinned } from "@/lib/repositories/chat.repository"
import { apiErrorSchema } from "@/lib/validators/portal"

const pinBodySchema = z.object({
  pinned: z.boolean(),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; msgId: string }> }
) {
  try {
    const auth = requireAuth(request)
    const { id: channelId, msgId } = await context.params
    const parsed = pinBodySchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректный запрос", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }

    const message = await setMessagePinned(channelId, msgId, auth.userId, parsed.data.pinned)
    return NextResponse.json({ item: message })
  } catch (error) {
    const known = error as Partial<AuthError> & { message?: string }
    const message = known.message ?? "Ошибка"
    const status = message.includes("Нет доступа")
      ? 403
      : message.includes("не найдено")
        ? 404
        : (known.status ?? 500)
    return NextResponse.json(
      apiErrorSchema.parse({
        error: status === 500 ? "Не удалось закрепить сообщение" : message,
        code: status === 403 ? "FORBIDDEN" : status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
      }),
      { status }
    )
  }
}
