import type { NextResponse } from "next/server"
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  PASSWORD_SETUP_COOKIE,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
  validateCookieConfig,
} from "@/lib/auth/tokens"

export const privateAuthHeaders = { "Cache-Control": "private, no-store" }

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_TOKEN_COOKIE, "", validateCookieConfig(0))
  response.cookies.set(REFRESH_TOKEN_COOKIE, "", validateCookieConfig(0))
}

export function clearPasswordSetupCookie(response: NextResponse) {
  response.cookies.set(PASSWORD_SETUP_COOKIE, "", validateCookieConfig(0))
}

export function setSessionCookies(response: NextResponse, accessToken: string, refreshToken: string) {
  response.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, validateCookieConfig(ACCESS_TOKEN_TTL_SECONDS))
  response.cookies.set(REFRESH_TOKEN_COOKIE, refreshToken, validateCookieConfig(REFRESH_TOKEN_TTL_SECONDS))
}
