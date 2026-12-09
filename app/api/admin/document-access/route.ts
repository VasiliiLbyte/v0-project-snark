import type { NextRequest } from "next/server"
import { AuthError, requireRole } from "@/lib/auth/request-auth"
import { respond } from "@/lib/contact-network/http"
import { album, findDocument } from "@/lib/contact-network/model"
import { settings, saveSettings } from "@/lib/contact-network/server"
function documentId(request: NextRequest) {
  const ids = request.nextUrl.searchParams.getAll("document")
  const doc = findDocument(ids[0] ?? album.id)
  if (ids.length > 1 || !doc) throw new AuthError("Документ не найден", 404, "NOT_FOUND")
  return doc.id
}
export function GET(request: NextRequest) {
  return respond(async () => {
    const { userId } = await requireRole(request, ["admin"])
    return settings(documentId(request), userId)
  })
}
export function PUT(request: NextRequest) {
  return respond(async () => {
    const { userId } = await requireRole(request, ["admin"])
    return saveSettings(documentId(request), userId, await request.json())
  })
}
