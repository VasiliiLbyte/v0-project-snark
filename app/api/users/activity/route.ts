import { and, eq, inArray, sql } from "drizzle-orm"
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { writeAuditLog } from "@/lib/audit/log"
import { AuthError, requireAuth } from "@/lib/auth/request-auth"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { users } from "@/lib/db/schema"

const requestSchema = z.object({
  active: z.boolean(),
  ids: z.array(z.string().min(1).max(64)).max(100),
}).strict()
const mockSeen = new Map<string, number>()
const activeAccount = and(eq(users.isActive, true), eq(users.mustChangePassword, false))

// Group repeated reads of the same visible list into one audit entry per 15 minutes.
const recentReads = new Map<string, number>()
async function auditRead(userId: string, ids: string[]) {
  if (!ids.length) return
  const resourceId = ids.sort().join(",")
  const key = userId + ":" + resourceId
  const now = Date.now()
  if ((recentReads.get(key) ?? 0) > now) return
  if (recentReads.size >= 5000) recentReads.clear()
  recentReads.set(key, now + 900_000)
  await writeAuditLog({ userId, action: "employees:activity:read", resourceType: "users", resourceId, statusCode: 200 })
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return NextResponse.json({ error: "Ожидается JSON" }, { status: 415 })
    }
    const parsed = requestSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 })
    const { active, ids } = parsed.data
    const seen: Record<string, number> = {}
    if (isMockDb()) {
      if (active) mockSeen.set(userId, Date.now())
      for (const id of ids) {
        const value = mockSeen.get(id)
        if (value) seen[id] = value
      }
    } else {
      if (!ids.every(id => z.string().uuid().safeParse(id).success)) {
        return NextResponse.json({ error: "Некорректный идентификатор" }, { status: 400 })
      }
      const viewer = and(eq(users.id, userId), activeAccount)
      const [allowed] = await db.select({ id: users.id }).from(users).where(viewer)
      if (!allowed) throw new AuthError("Нет доступа", 403, "FORBIDDEN")
      if (active) {
        await db.update(users).set({ lastSeenAt: sql`now()` }).where(and(viewer,
          sql`(${users.lastSeenAt} is null or ${users.lastSeenAt} < now() - interval '25 seconds')`))
      }
      if (ids.length) {
        const rows = await db.select({ id: users.id, seen: users.lastSeenAt }).from(users)
          .where(and(eq(users.isActive, true), inArray(users.id, ids)))
        for (const row of rows) if (row.seen) seen[row.id] = row.seen.getTime()
        await auditRead(userId, Object.keys(seen))
      }
    }
    return NextResponse.json({ now: Date.now(), seen }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status })
    return NextResponse.json({ error: "Активность временно недоступна" }, { status: 503 })
  }
}
