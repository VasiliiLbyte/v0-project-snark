import { NextRequest, NextResponse } from "next/server"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { listChannelMembers } from "@/lib/repositories/chat.repository"
import { getFileStorage } from "@/lib/storage/index"
import { apiErrorSchema } from "@/lib/validators/portal"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const auth = requireAuth(request)
    const { id: channelId } = await context.params
    await listChannelMembers(channelId, auth.userId)

    const key = request.nextUrl.searchParams.get("key")?.trim()
    if (!key || !key.startsWith(`chat/${channelId}/`)) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректный ключ файла", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }

    const url = await getFileStorage().getPreviewUrl(key)
    return NextResponse.redirect(url)
  } catch (error) {
    const known = error as Partial<AuthError>
    const message = error instanceof Error ? error.message : "Не удалось скачать файл"
    const status = known.status ?? (message.includes("доступа") ? 403 : 500)
    return NextResponse.json(
      apiErrorSchema.parse({
        error: message,
        code: status === 403 ? "FORBIDDEN" : "INTERNAL_ERROR",
      }),
      { status }
    )
  }
}
