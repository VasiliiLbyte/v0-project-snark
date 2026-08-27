import { NextRequest, NextResponse } from "next/server"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { publishUserPresence } from "@/lib/repositories/chat.repository"
import { apiErrorSchema, chatPresenceSchema } from "@/lib/validators/portal"

export async function POST(request: NextRequest) {
  try {
    const auth = requireAuth(request)
    const body = await request.json().catch(() => ({}))
    const parsed = chatPresenceSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректный статус", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }
    await publishUserPresence(auth.userId, parsed.data.status)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    const known = error as Partial<AuthError>
    const status = known.status ?? 500
    return NextResponse.json(
      apiErrorSchema.parse({
        error: known.message ?? "Не удалось обновить присутствие",
        code: status === 500 ? "INTERNAL_ERROR" : (known.code ?? "AUTH_ERROR"),
      }),
      { status }
    )
  }
}
