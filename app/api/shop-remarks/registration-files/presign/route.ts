import { NextResponse, type NextRequest } from "next/server"
import { requireShopRemarkActor, shopRemarkApiError } from "@/lib/shop-remarks/api"
import { presignShopRemarkFileUpload } from "@/lib/shop-remarks/file-storage"
import { assertShopRemarkCanRegister } from "@/lib/shop-remarks/policy"
import { shopRemarkRegistrationUploadSchema } from "@/lib/validators/shop-remark-result-files"

export async function POST(request: NextRequest) {
  try {
    const actor = await requireShopRemarkActor(request)
    assertShopRemarkCanRegister(actor.roles)
    const input = shopRemarkRegistrationUploadSchema.parse(await request.json().catch(() => null))
    const upload = await presignShopRemarkFileUpload({ stage: "registration", actor, requestId: input.requestId }, input)
    return NextResponse.json({ item: upload }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}
