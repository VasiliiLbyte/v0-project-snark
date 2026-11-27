import { NextRequest, NextResponse } from "next/server"
import { AuthError, requireAuth } from "@/lib/auth/request-auth"
import { writeAuditLog } from "@/lib/audit/log"
import { getPortalRepositoryServer } from "@/lib/repositories/portal-repository.server"
import { saveAvatarFile, validateAvatarFile } from "@/lib/storage/save-avatar-file"
import { apiErrorSchema, currentUserResponseSchema } from "@/lib/validators/portal"

export async function POST(request: NextRequest) {
  try {
    const auth = requireAuth(request)
    const formData = await request.formData()
    const file = formData.get("file")

    if (!(file instanceof File)) {
      const payload = apiErrorSchema.parse({
        error: "Выберите файл изображения",
        code: "INVALID_PAYLOAD",
      })
      return NextResponse.json(payload, { status: 400 })
    }

    const validationError = validateAvatarFile(file)
    if (validationError) {
      const payload = apiErrorSchema.parse({
        error: validationError,
        code: "INVALID_PAYLOAD",
      })
      return NextResponse.json(payload, { status: 400 })
    }

    const avatarUrl = await saveAvatarFile(file)
    const updated = await getPortalRepositoryServer().updateProfile(auth.userId, { avatarUrl })
    const response = currentUserResponseSchema.parse({ profile: updated })

    await writeAuditLog({
      userId: auth.userId,
      action: "profile:avatar-upload",
      resourceType: "users",
      resourceId: auth.userId,
      statusCode: 200,
    })

    return NextResponse.json(response)
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500
    const payload =
      error instanceof AuthError
        ? apiErrorSchema.parse({
            error: error.message,
            code: error.code,
          })
        : apiErrorSchema.parse({
            error: "Не удалось загрузить фото. Повторите попытку.",
            code: "INTERNAL_ERROR",
          })

    await writeAuditLog({
      action: "profile:avatar-upload",
      resourceType: "users",
      statusCode: status,
    })
    return NextResponse.json(payload, { status })
  }
}
