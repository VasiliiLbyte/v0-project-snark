import { NextResponse } from "next/server"
import { clearPasswordSetupCookie, privateAuthHeaders, setSessionCookies } from "@/lib/auth/auth-response"
import { createSession } from "@/lib/auth/session"
import { generateAccessToken, generateRefreshToken } from "@/lib/auth/tokens"
import type { User } from "@/types/auth"

export async function createLoginResponse(
  user: User, saveSession: (session: Parameters<typeof createSession>[0]) => Promise<unknown> = createSession,
) {
  const accessToken = generateAccessToken({ userId: user.id, email: user.email, role: user.role })
  const refreshToken = generateRefreshToken({ userId: user.id })
  await saveSession({ userId: user.id, refreshToken })
  const response = NextResponse.json({ accessToken, user, role: user.role }, { headers: privateAuthHeaders })
  setSessionCookies(response, accessToken, refreshToken)
  clearPasswordSetupCookie(response)
  return response
}
