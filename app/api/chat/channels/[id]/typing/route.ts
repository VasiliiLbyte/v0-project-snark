import { NextRequest, NextResponse } from "next/server"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { assertTypingRateLimit } from "@/lib/realtime/rate-limit"
import { publishTypingSignal } from "@/lib/repositories/chat.repository"
import { formatFullName } from "@/lib/portal-data/format-name"
import { db } from "@/lib/db/client"
import { users } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { isMockDb } from "@/lib/config/mode"
import { apiErrorSchema } from "@/lib/validators/portal"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const auth = requireAuth(request)
    const { id: channelId } = await context.params
    assertTypingRateLimit(auth.userId)

    let userName = "Сотрудник"
    if (isMockDb()) {
      const { mockDisplayName } = await import("@/lib/auth/mock-users")
      userName = mockDisplayName(auth.userId) || userName
    } else {
      const [row] = await db
        .select({ firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(eq(users.id, auth.userId))
        .limit(1)
      if (row) userName = formatFullName(row.lastName, row.firstName)
    }

    await publishTypingSignal(channelId, auth.userId, userName)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    const known = error as Partial<AuthError>
    const message = error instanceof Error ? error.message : "Не удалось отправить сигнал"
    const status =
      known.status ??
      (message.includes("Слишком") ? 429 : message.includes("доступа") ? 403 : 500)
    return NextResponse.json(
      apiErrorSchema.parse({
        error: message,
        code:
          status === 429 ? "RATE_LIMITED" : status === 403 ? "FORBIDDEN" : "INTERNAL_ERROR",
      }),
      { status }
    )
  }
}
