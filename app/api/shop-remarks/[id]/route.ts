import { NextResponse, type NextRequest } from "next/server"
import { getShopRemark, updateShopRemark } from "@/lib/repositories/shop-remarks.repository"
import { requireShopRemarkActor, shopRemarkApiError } from "@/lib/shop-remarks/api"
import { ShopRemarkError } from "@/lib/shop-remarks/policy"
import { shopRemarkActionSchema, shopRemarkIdSchema } from "@/lib/validators/shop-remarks"

type Context = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  try {
    const actor = await requireShopRemarkActor(request)
    const id = shopRemarkIdSchema.parse((await context.params).id)
    const item = await getShopRemark(actor, id)
    if (!item) throw new ShopRemarkError("Замечание не найдено или доступ закрыт", 404)
    return NextResponse.json({ item }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const actor = await requireShopRemarkActor(request)
    const id = shopRemarkIdSchema.parse((await context.params).id)
    const input = shopRemarkActionSchema.parse(await request.json().catch(() => null))
    return NextResponse.json({ item: await updateShopRemark(actor, id, input) })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}
