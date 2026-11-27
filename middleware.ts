import { NextRequest, NextResponse } from "next/server"
import { jwtVerify } from "jose"
import type { Session, UserRole } from "@/types/auth"
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
  type AccessTokenPayload,
  validateCookieConfig,
} from "@/lib/auth/tokens"

const PUBLIC_PATHS = ["/", "/login", "/forbidden"]

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true
  // ВНИМАНИЕ: /api/* полностью покрывает /api/auth/* (мёртвая ветка удалена, A-7).
  // /api/* пропускается намеренно: аутентификация в route.ts через requireAuth(),
  // а не в middleware.
  if (pathname.startsWith("/api/")) return true
  if (pathname.startsWith("/_next/")) return true
  if (pathname.startsWith("/static/")) return true
  if (pathname === "/favicon.ico") return true
  // Публичная статика из /public (лого, иконки, шрифты) — иначе на неавторизованных
  // страницах (/login) middleware редиректит ассеты на /login (307) и они «ломаются».
  if (/\.(svg|png|jpe?g|gif|webp|ico|woff2?|ttf|otf)$/i.test(pathname)) return true
  return false
}

function extractAccessToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization")
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length)
  }
  return request.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? null
}

function isAdminRoute(pathname: string): boolean {
  return pathname.startsWith("/admin")
}

function isPrivilegedRole(role: UserRole): boolean {
  return role === "admin" || role === "hr_manager"
}

function redirectToLogin(request: NextRequest): NextResponse {
  const loginUrl = new URL("/login", request.url)
  return NextResponse.redirect(loginUrl)
}

function forbiddenResponse(request: NextRequest): NextResponse {
  // A-6: вместо сырого JSON — красивый 403 через rewrite на /forbidden.
  // Статус 403 сохраняется (клиент/поисковики видят настоящий 403),
  // а пользователь получает страницу портала в (main)-лейауте.
  return NextResponse.rewrite(new URL("/forbidden", request.url), { status: 403 })
}

function attachSessionHeaders(request: NextRequest, payload: Session): NextResponse {
  const requestHeaders = new Headers(request.headers)
  // A-5: x-user-department НЕ инжектится в middleware — в access-токене нет
  // departmentId (только userId/email/role), а БД-запрос в edge-рантайме
  // недопустим (pg Pool + лишний round-trip на каждый SSR-запрос). Вместо
  // этого отдел резолвится на сервере: lib/auth/server-session.ts →
  // getServerDepartmentId(userId). Здесь же удаляем клиентский заголовок,
  // чтобы его нельзя было подделать (страницы должны использовать только
  // серверное значение; /api/* вообще не читает этот заголовок).
  requestHeaders.delete("x-user-department")
  requestHeaders.set("x-user-id", payload.userId)
  requestHeaders.set("x-user-role", payload.role)
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })
}

async function tryRefresh(request: NextRequest): Promise<{
  payload: Session | null
  setCookie: string | null
}> {
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value
  if (!refreshToken) return { payload: null, setCookie: null }

  const refreshResponse = await fetch(new URL("/api/auth/refresh", process.env.PORTAL_INTERNAL_URL || request.url), {
    method: "POST",
    headers: {
      cookie: request.headers.get("cookie") ?? "",
      "content-type": "application/json",
    },
  })

  if (!refreshResponse.ok) {
    return { payload: null, setCookie: null }
  }

  const responseBody = (await refreshResponse.json()) as {
    accessToken?: string
    user?: { role?: UserRole }
  }

  if (!responseBody.accessToken) {
    return { payload: null, setCookie: null }
  }

  const decoded = await verifyAccessTokenEdge(responseBody.accessToken)
  if (!decoded) {
    return { payload: null, setCookie: null }
  }
  const payload: Session = {
    userId: decoded.userId,
    role: decoded.role,
    iat: decoded.iat ?? 0,
    exp: decoded.exp ?? 0,
  }

  return {
    payload,
    setCookie: refreshResponse.headers.get("set-cookie"),
  }
}

export async function middleware(request: NextRequest) {
  validateCookieConfig(ACCESS_TOKEN_TTL_SECONDS)

  const { pathname } = request.nextUrl

  if (isPublicPath(pathname)) {
    return NextResponse.next()
  }

  const accessToken = extractAccessToken(request)
  let payload: Session | null = null
  let propagatedSetCookie: string | null = null

  if (accessToken) {
    const verified = await verifyAccessTokenEdge(accessToken)
    if (verified) {
      payload = {
        userId: verified.userId,
        role: verified.role,
        iat: verified.iat ?? 0,
        exp: verified.exp ?? 0,
      }
    } else {
      const refreshed = await tryRefresh(request)
      payload = refreshed.payload
      propagatedSetCookie = refreshed.setCookie
    }
  } else {
    const refreshed = await tryRefresh(request)
    payload = refreshed.payload
    propagatedSetCookie = refreshed.setCookie
  }

  if (!payload) {
    return redirectToLogin(request)
  }

  if (isAdminRoute(pathname) && !isPrivilegedRole(payload.role)) {
    return forbiddenResponse(request)
  }

  const response = attachSessionHeaders(request, payload)
  if (propagatedSetCookie) {
    response.headers.set("set-cookie", propagatedSetCookie)
  }
  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}

async function verifyAccessTokenEdge(token: string): Promise<AccessTokenPayload | null> {
  const secret = process.env.JWT_ACCESS_SECRET
  if (!secret) return null

  try {
    const encoder = new TextEncoder()
    const { payload } = await jwtVerify(token, encoder.encode(secret))

    if (typeof payload.userId !== "string") return null
    if (typeof payload.email !== "string") return null
    if (typeof payload.role !== "string") return null

    return {
      userId: payload.userId,
      email: payload.email,
      role: payload.role as UserRole,
      iat: payload.iat,
      exp: payload.exp,
    }
  } catch {
    return null
  }
}
