import { NextResponse } from "next/server"
import { ZodError } from "zod"
import { AuthError } from "@/lib/auth/request-auth"
import { DesignTaskError } from "@/lib/design-tasks/policy"

export const designTaskPrivateHeaders = { "Cache-Control": "private, no-store" }

export function designTaskJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: designTaskPrivateHeaders })
}

export function designTaskApiError(error: unknown) {
  if (error instanceof ZodError) return designTaskJson({ error: error.issues[0]?.message ?? "Проверьте данные" }, 400)
  if (error instanceof DesignTaskError || error instanceof AuthError) return designTaskJson({ error: error.message }, error.status)
  return designTaskJson({ error: "Не удалось выполнить действие. Повторите попытку" }, 500)
}
