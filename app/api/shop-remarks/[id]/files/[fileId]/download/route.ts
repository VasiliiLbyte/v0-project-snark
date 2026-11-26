import { NextResponse, type NextRequest } from "next/server"
import { writeAuditLog } from "@/lib/audit/log"
import { getShopRemarkFile } from "@/lib/repositories/shop-remarks.repository"
import { requireShopRemarkActor, shopRemarkApiError } from "@/lib/shop-remarks/api"
import { shopRemarkFileDownloadUrl } from "@/lib/shop-remarks/file-storage"
import { shopRemarkIdSchema } from "@/lib/validators/shop-remarks"

export async function GET(request: NextRequest, context: { params: Promise<{ id: string; fileId: string }> }) {
  try {
    const actor = await requireShopRemarkActor(request)
    const { id, fileId } = await context.params
    const file = await getShopRemarkFile(actor, shopRemarkIdSchema.parse(id), shopRemarkIdSchema.parse(fileId))
    const url = await shopRemarkFileDownloadUrl(file)
    await writeAuditLog({
      userId: actor.id, action: `shop_remark.${file.stage}_file.download`,
      resourceType: `shop_remark_${file.stage}_file`, resourceId: file.id,
    })
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    return shopRemarkApiError(error)
  }
}
