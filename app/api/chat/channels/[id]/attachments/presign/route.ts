import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { listChannelMembers } from "@/lib/repositories/chat.repository"
import { getFileStorage } from "@/lib/storage/index"
import { apiErrorSchema, chatAttachmentPresignSchema } from "@/lib/validators/portal"

interface RouteContext {
  params: Promise<{ id: string }>
}

const ALLOWED_MIME = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/jpeg",
  "image/png",
  "image/jpg",
])

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const auth = requireAuth(request)
    const { id: channelId } = await context.params
    // membership check
    await listChannelMembers(channelId, auth.userId)

    const body = await request.json()
    const parsed = chatAttachmentPresignSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректные данные файла", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }

    const contentType = parsed.data.contentType.toLowerCase()
    if (!ALLOWED_MIME.has(contentType)) {
      return NextResponse.json(
        apiErrorSchema.parse({
          error: "Допустимы pdf, doc, docx, xls, xlsx, jpg, png",
          code: "INVALID_MIME",
        }),
        { status: 400 }
      )
    }

    const safeName = parsed.data.fileName.replace(/[^\w.\-()+ ]+/g, "_").slice(0, 180)
    const objectKey = `chat/${channelId}/${auth.userId}/${randomUUID()}-${safeName}`
    const { uploadUrl, expiresAt } = await getFileStorage().getPresignedUploadUrl({
      objectKey,
      contentType,
      expiresInSeconds: 300,
    })

    return NextResponse.json({
      uploadUrl,
      expiresAt,
      objectKey,
      fileName: parsed.data.fileName,
      contentType,
      sizeBytes: parsed.data.sizeBytes,
    })
  } catch (error) {
    const known = error as Partial<AuthError>
    const message = error instanceof Error ? error.message : "Не удалось подготовить загрузку"
    const status =
      known.status ?? (message.includes("доступа") ? 403 : 500)
    return NextResponse.json(
      apiErrorSchema.parse({
        error: message,
        code: status === 403 ? "FORBIDDEN" : "INTERNAL_ERROR",
      }),
      { status }
    )
  }
}
