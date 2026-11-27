import "server-only"
import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { eq } from "drizzle-orm"
import { hasAdminAccess } from "@/lib/auth/admin-access"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { users } from "@/lib/db/schema"
import { USER_ROLES } from "@/lib/auth/roles"
import type { UserRole } from "@/types/auth"

export interface ServerSession {
  userId: string
  role: UserRole
}

function isValidRole(value: string): value is UserRole {
  return USER_ROLES.some((role) => role === value)
}

export async function getServerSession(): Promise<ServerSession | null> {
  const requestHeaders = await headers()
  const userId = requestHeaders.get("x-user-id")
  const role = requestHeaders.get("x-user-role")
  if (!userId || !role || !isValidRole(role)) return null
  return { userId, role }
}

export const requireAdminSession = cache(async (): Promise<ServerSession> => {
  const session = await getServerSession()
  if (!session) redirect("/login")
  if (session.role !== "admin" || !(await hasAdminAccess(session.userId))) redirect("/forbidden")
  return session
})

/**
 * A-5: серверное разрешение departmentId по userId (БД), с дедупликацией
 * на один рендер-запрос через React cache().
 *
 * Почему НЕ в middleware: access-токен не содержит departmentId (только
 * userId/email/role), а БД-запрос в edge-рантайме недопустим — клиент
 * lib/db/client.ts это pg Pool (node-postgres), плюс это добавил бы
 * round-trip к БД на каждый SSR-навигационный запрос. API-роуты при этом
 * и так резолвят отдел из БД после requireAuth() и никогда не читают
 * клиентские x-user-* заголовки.
 */
export const getServerDepartmentId = cache(
  async (userId: string): Promise<string | null> => {
    // mock-репозиторий не фильтрует документы по отделу — БД-запрос не нужен.
    if (isMockDb()) return null
    const [row] = await db
      .select({ departmentId: users.departmentId })
      .from(users)
      .where(eq(users.id, userId))
    return row?.departmentId ?? null
  }
)
