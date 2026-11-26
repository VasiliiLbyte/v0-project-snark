import { NextResponse, type NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { getShopRemarkActor } from "@/lib/shop-remarks/access"
import { shopRemarkApiError } from "@/lib/shop-remarks/api"

export async function GET(request: NextRequest) {
  try {
    const { userId } = requireAuth(request)
    return NextResponse.json({ enabled: !!(await getShopRemarkActor(userId)) }, {
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}
