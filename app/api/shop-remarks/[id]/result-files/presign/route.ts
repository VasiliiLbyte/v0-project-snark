import { NextResponse, type NextRequest } from "next/server"
import { assertShopRemarkCanResolve } from "@/lib/repositories/shop-remarks.repository"
import { requireShopRemarkActor, shopRemarkApiError } from "@/lib/shop-remarks/api"
import { presignShopRemarkFileUpload } from "@/lib/shop-remarks/file-storage"
import { shopRemarkResultUploadSchema } from "@/lib/validators/shop-remark-result-files"
import { shopRemarkIdSchema } from "@/lib/validators/shop-remarks"

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireShopRemarkActor(request)
    const remarkId = shopRemarkIdSchema.parse((await context.params).id)
    const input = shopRemarkResultUploadSchema.parse(await request.json().catch(() => null))
    await assertShopRemarkCanResolve(actor, remarkId, input.version)
    const upload = await presignShopRemarkFileUpload({ stage: "result", actor, remarkId, version: input.version }, input)
    return NextResponse.json({ item: upload }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}
