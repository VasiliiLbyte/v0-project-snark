import "server-only"
import { and, eq } from "drizzle-orm"
import { findMockAuthUserById } from "@/lib/auth/mock-users"
import { isMockAuth } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { users } from "@/lib/db/schema"
import { findMockPortalAccount } from "@/lib/repositories/portal-repository.mock"

export async function hasAdminAccess(userId: string): Promise<boolean> {
  if (isMockAuth()) {
    const account = findMockPortalAccount({ id: userId })
    if (account) return account.role === "admin" && account.isActive && !account.credentials?.mustChangePassword
    const user = findMockAuthUserById(userId)
    return user?.role === "admin" && user.isActive
  }
  const [admin] = await db.select({ id: users.id }).from(users).where(and(
    eq(users.id, userId), eq(users.role, "admin"), eq(users.isActive, true), eq(users.mustChangePassword, false),
  ))
  return admin !== undefined
}
