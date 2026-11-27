import type { NextRequest } from "next/server"
import { accessTokenRole } from "@/lib/auth/roles"
import type { AccessTokenPayload } from "@/lib/auth/tokens"
import { ACCESS_TOKEN_COOKIE, verifyToken } from "@/lib/auth/tokens"
import type { UserRole } from "@/types/auth"

export interface RequestAuthContext {
  userId: string
  role: UserRole
  email: string
}

export class AuthError extends Error {
  status: number
  code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function extractAccessToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization")
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length)
  }
  return request.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? null
}

export function requireAuth(request: NextRequest): RequestAuthContext {
  const token = extractAccessToken(request)
  if (!token) {
    throw new AuthError("Требуется авторизация", 401, "UNAUTHORIZED")
  }

  try {
    const payload = verifyToken<AccessTokenPayload>(token, "access")
    const role = accessTokenRole(payload.role)
    if (!role || typeof payload.userId !== "string" || typeof payload.email !== "string") {
      throw new Error("Invalid session claims")
    }
    return {
      userId: payload.userId,
      role,
      email: payload.email,
    }
  } catch {
    throw new AuthError("Недействительный токен доступа", 401, "INVALID_TOKEN")
  }
}

export async function requireRole(request: NextRequest, allowedRoles: UserRole[]): Promise<RequestAuthContext> {
  const auth = requireAuth(request)
  if (!allowedRoles.includes(auth.role)) {
    throw new AuthError("Недостаточно прав доступа", 403, "FORBIDDEN")
  }
  if (auth.role === "admin") {
    const { hasAdminAccess } = await import("@/lib/auth/admin-access")
    if (!(await hasAdminAccess(auth.userId))) {
      throw new AuthError("Недостаточно прав доступа", 403, "FORBIDDEN")
    }
  }
  return auth
}
