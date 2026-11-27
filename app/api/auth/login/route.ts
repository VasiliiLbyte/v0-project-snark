import { eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { clearSessionCookies, privateAuthHeaders } from "@/lib/auth/auth-response"
import { createLoginResponse } from "@/lib/auth/login-session"
import { mockCreateSession } from "@/lib/auth/mock-session"
import { findMockAuthUser } from "@/lib/auth/mock-users"
import { passwordSetupCredential } from "@/lib/auth/password-setup"
import { verifyPassword } from "@/lib/auth/password"
import {
  generatePasswordSetupToken,
  PASSWORD_SETUP_COOKIE,
  PASSWORD_SETUP_TTL_SECONDS,
  validateCookieConfig,
} from "@/lib/auth/tokens"
import { isMockAuth } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { users } from "@/lib/db/schema"
import { findMockPortalAccount } from "@/lib/repositories/portal-repository.mock"
import { loginSchema } from "@/lib/validators/auth"

function invalidCredentials() {
  return NextResponse.json({ error: "Неверный email или пароль" }, { status: 401 })
}

function inactiveAccount() {
  return NextResponse.json({ error: "Аккаунт деактивирован" }, { status: 403 })
}

function requirePasswordChange(userId: string, passwordHash: string) {
  const response = NextResponse.json({ mustChangePassword: true }, { headers: privateAuthHeaders })
  clearSessionCookies(response)
  response.cookies.set(
    PASSWORD_SETUP_COOKIE,
    generatePasswordSetupToken(userId, passwordSetupCredential(passwordHash)),
    validateCookieConfig(PASSWORD_SETUP_TTL_SECONDS),
  )
  return response
}

export async function POST(request: Request) {
  try {
    const parsed = loginSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Проверьте корректность введенных данных" }, { status: 400 })
    }
    const { email, password } = parsed.data

    if (isMockAuth()) {
      const account = findMockPortalAccount({ email })
      if (account?.credentials) {
        const { credentials, ...user } = account
        if (!(await verifyPassword(password, credentials.passwordHash))) return invalidCredentials()
        if (!user.isActive) return inactiveAccount()
        if (credentials.mustChangePassword) return requirePasswordChange(user.id, credentials.passwordHash)
        return await createLoginResponse(user, mockCreateSession)
      }

      const mockUser = findMockAuthUser(email, password)
      if (!mockUser) return invalidCredentials()
      if (!mockUser.isActive) return inactiveAccount()
      const { id, firstName, lastName, role, departmentId, isActive } = mockUser
      return await createLoginResponse({ id, email, firstName, lastName, role, departmentId, isActive }, mockCreateSession)
    }

    const [account] = await db.select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      mustChangePassword: users.mustChangePassword,
      firstName: users.firstName,
      lastName: users.lastName,
      role: users.role,
      departmentId: users.departmentId,
      isActive: users.isActive,
    }).from(users).where(eq(users.email, email))

    if (!account || !(await verifyPassword(password, account.passwordHash))) return invalidCredentials()
    const { passwordHash, mustChangePassword, ...user } = account
    if (!user.isActive) return inactiveAccount()
    if (mustChangePassword) return requirePasswordChange(user.id, passwordHash)

    const now = new Date()
    await db.update(users).set({ lastLoginAt: now, updatedAt: now }).where(eq(users.id, user.id)).catch(() => null)
    return await createLoginResponse(user)
  } catch {
    return NextResponse.json({ error: "Не удалось выполнить вход. Попробуйте позже." }, { status: 500 })
  }
}
