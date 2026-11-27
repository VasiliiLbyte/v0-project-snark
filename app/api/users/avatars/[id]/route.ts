import { NextResponse, type NextRequest } from "next/server"
import { AuthError, requireAuth } from "@/lib/auth/request-auth"
import { getAvatarDownloadUrl } from "@/lib/storage/save-avatar-file"
import { profileAvatarIdSchema } from "@/lib/validators/portal"

const headers = { "Cache-Control": "private, no-store" }

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireAuth(request)
    const id = profileAvatarIdSchema.safeParse((await params).id)
    if (!id.success) {
      return NextResponse.json({ error: "Фото не найдено" }, { status: 404, headers })
    }

    const url = await getAvatarDownloadUrl(id.data)
    return NextResponse.redirect(url, { headers })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers })
    }
    return NextResponse.json({ error: "Не удалось открыть фото" }, { status: 503, headers })
  }
}
