import "server-only"
import { NextResponse, type NextRequest } from "next/server"
import { ZodError } from "zod"
import { AuthError, requireAuth } from "@/lib/auth/request-auth"
import { getShopRemarkActor } from "@/lib/shop-remarks/access"
import { ShopRemarkError } from "@/lib/shop-remarks/policy"

export async function requireShopRemarkActor(request: NextRequest) {
  const { userId } = requireAuth(request)
  const actor = await getShopRemarkActor(userId)
  if (!actor) throw new ShopRemarkError("Доступ к пилоту замечаний цеха закрыт", 403)
  return actor
}

export function shopRemarkApiError(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
  }
  if (error instanceof ZodError) {
    const issues = error.issues.map(({ path, message }) => ({ field: path.join("."), message }))
    return NextResponse.json({ error: "Проверьте поля формы", issues }, { status: 400 })
  }
  if (error instanceof ShopRemarkError) {
    const issues = error.field ? [{ field: error.field, message: error.message }] : undefined
    return NextResponse.json({ error: error.message, issues }, { status: error.status })
  }
  return NextResponse.json({ error: "Не удалось выполнить действие. Повторите попытку" }, { status: 500 })
}
