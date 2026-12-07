import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/auth/request-auth"
import { respond } from "@/lib/contact-network/http"
import { settings, saveSettings } from "@/lib/contact-network/server"
export function GET(request: NextRequest) {
  return respond(async () => settings((await requireRole(request, ["admin"])).userId))
}
export function PUT(request: NextRequest) {
  return respond(async () => saveSettings((await requireRole(request, ["admin"])).userId, await request.json()))
}
