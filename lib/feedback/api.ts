import "server-only"
import { NextResponse } from "next/server"
import { ZodError } from "zod"
import { AuthError } from "@/lib/auth/request-auth"
import { FeedbackError } from "@/lib/feedback/error"

export const feedbackPrivateHeaders = { "Cache-Control": "private, no-store" }

export function feedbackJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: feedbackPrivateHeaders })
}

export function feedbackApiError(error: unknown) {
  if (error instanceof AuthError || error instanceof FeedbackError) {
    return feedbackJson({ error: error.message }, error.status)
  }
  if (error instanceof ZodError) {
    return feedbackJson({
      error: "Проверьте поля формы и вложения",
      issues: error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
    }, 400)
  }
  return feedbackJson({ error: "Не удалось выполнить действие. Повторите попытку." }, 500)
}
