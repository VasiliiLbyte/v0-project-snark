import { and, eq } from "drizzle-orm"
import { NextRequest, NextResponse } from "next/server"
import { writeAuditLog } from "@/lib/audit/log"
import { clearPasswordSetupCookie, privateAuthHeaders } from "@/lib/auth/auth-response"
import { createLoginResponse } from "@/lib/auth/login-session"
import { mockCreateSession } from "@/lib/auth/mock-session"
import { passwordSetupCredential } from "@/lib/auth/password-setup"
import { hashPassword, verifyPassword } from "@/lib/auth/password"
import { createSession } from "@/lib/auth/session"
import { PASSWORD_SETUP_COOKIE, verifyPasswordSetupToken } from "@/lib/auth/tokens"
import { isMockAuth } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { users } from "@/lib/db/schema"
import { findMockPortalAccount, setMockPortalPassword } from "@/lib/repositories/portal-repository.mock"
import { changePasswordSchema } from "@/lib/validators/auth"

function invalidSetup() {
  const response = NextResponse.json(
    { error: "Срок смены пароля истёк. Войдите снова." },
    { status: 401, headers: privateAuthHeaders },
  )
  clearPasswordSetupCookie(response)
  return response
}

function passwordError(message: string) {
  return NextResponse.json({ error: message }, { status: 400, headers: privateAuthHeaders })
}

export async function POST(request: NextRequest) {
  const setup = verifyPasswordSetupToken(request.cookies.get(PASSWORD_SETUP_COOKIE)?.value)
  if (!setup) return invalidSetup()

  const parsed = changePasswordSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return passwordError(parsed.error.issues[0]?.message ?? "Проверьте новый пароль")
  const { password } = parsed.data

  try {
    if (isMockAuth()) {
      const account = findMockPortalAccount({ id: setup.userId })
      if (!account?.isActive || !account.credentials?.mustChangePassword) return invalidSetup()
      const { credentials, ...user } = account
      const { passwordHash } = credentials
      if (passwordSetupCredential(passwordHash) !== setup.credential) return invalidSetup()
      if (await verifyPassword(password, passwordHash)) return passwordError("Новый пароль должен отличаться от временного")
      const nextHash = await hashPassword(password)
      const current = findMockPortalAccount({ id: setup.userId })
      if (!current?.isActive || current.credentials !== credentials) return invalidSetup()
      setMockPortalPassword(user.id, nextHash, false)
      return await createLoginResponse(user, mockCreateSession)
    }

    const [account] = await db.select({
      passwordHash: users.passwordHash,
      mustChangePassword: users.mustChangePassword,
      isActive: users.isActive,
    }).from(users).where(eq(users.id, setup.userId))
    if (!account?.isActive || !account.mustChangePassword ||
        passwordSetupCredential(account.passwordHash) !== setup.credential) return invalidSetup()
    if (await verifyPassword(password, account.passwordHash)) {
      return passwordError("Новый пароль должен отличаться от временного")
    }

    const passwordHash = await hashPassword(password)
    const now = new Date()
    const response = await db.transaction(async (tx) => {
      const [user] = await tx.update(users).set({
        passwordHash, mustChangePassword: false, lastLoginAt: now, updatedAt: now,
      }).where(and(
        eq(users.id, setup.userId), eq(users.isActive, true),
        eq(users.mustChangePassword, true), eq(users.passwordHash, account.passwordHash),
      )).returning({
        id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName,
        role: users.role, departmentId: users.departmentId, isActive: users.isActive,
      })
      return user ? createLoginResponse(user, (session) => createSession(session, tx)) : null
    })
    if (!response) return invalidSetup()

    await writeAuditLog({
      userId: setup.userId, action: "auth:password:setup", resourceType: "users",
      resourceId: setup.userId, statusCode: 200,
    })
    return response
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить пароль. Попробуйте ещё раз." }, { status: 500 })
  }
}
