import { NextResponse, type NextRequest } from "next/server"
import { createShopRemark, listShopRemarks } from "@/lib/repositories/shop-remarks.repository"
import { requireShopRemarkActor, shopRemarkApiError } from "@/lib/shop-remarks/api"
import { createShopRemarkSchema, shopRemarkListQuerySchema } from "@/lib/validators/shop-remarks"

export async function GET(request: NextRequest) {
  try {
    const actor = await requireShopRemarkActor(request)
    const query = shopRemarkListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams))
    return NextResponse.json(await listShopRemarks(actor, query), {
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireShopRemarkActor(request)
    const input = createShopRemarkSchema.parse(await request.json().catch(() => null))
    const { created, ...item } = await createShopRemark(actor, input)
    return NextResponse.json({ item }, { status: created ? 201 : 200 })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}
