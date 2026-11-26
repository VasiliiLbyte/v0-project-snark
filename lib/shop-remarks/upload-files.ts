import { remarkFormValue, submitRemarkRequest, type ShopRemarkRequestResult } from "@/lib/shop-remarks/ui"
import { shopRemarkUploadMetadataSchema, type ShopRemarkUploadMetadata, type UploadedShopRemarkFile } from "@/lib/validators/shop-remark-result-files"
import { SHOP_REMARK_RESULT_FILE_FORMATS, SHOP_REMARK_RESULT_FILE_KINDS } from "@/types/shop-remarks"

type UploadResult = ShopRemarkRequestResult<UploadedShopRemarkFile[]>

export async function uploadRemarkFiles(presignPath: string, reference: { version: number } | { requestId: string }, form: FormData): Promise<UploadResult> {
  const pending: { file: File; revision: string; metadata: ShopRemarkUploadMetadata }[] = []
  for (const kind of SHOP_REMARK_RESULT_FILE_KINDS) {
    const file = form.get(kind)
    if (!(file instanceof File) || !file.name) continue

    const revision = remarkFormValue(form, `${kind}Revision`)
    if (!revision) return { ok: false, status: 400, message: `Укажите ревизию для ${SHOP_REMARK_RESULT_FILE_FORMATS[kind].label}` }
    const metadata = shopRemarkUploadMetadataSchema.safeParse({ kind, fileName: file.name, sizeBytes: file.size })
    if (!metadata.success) return { ok: false, status: 400, message: metadata.error.issues[0].message }
    pending.push({ file, revision, metadata: metadata.data })
  }

  const uploaded: UploadedShopRemarkFile[] = []
  for (const { file, revision, metadata } of pending) {
    const upload = await submitRemarkRequest<{ uploadId: string; uploadUrl: string; contentType: string }>(
      presignPath, "POST", { ...metadata, ...reference },
    )
    if (!upload.ok) return upload
    const { uploadId, uploadUrl, contentType } = upload.item

    try {
      const response = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": contentType }, credentials: "omit" })
      if (!response.ok) return { ok: false, status: response.status, message: `Не удалось загрузить ${file.name}. Повторите попытку` }
    } catch {
      return { ok: false, status: 0, message: "Не удалось связаться с хранилищем. Повторите попытку" }
    }
    uploaded.push({ kind: metadata.kind, fileName: metadata.fileName, revision, uploadId })
  }

  return { ok: true, item: uploaded }
}
