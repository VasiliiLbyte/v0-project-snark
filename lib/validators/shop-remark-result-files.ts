import { z } from "zod"
import {
  SHOP_REMARK_RESULT_FILE_FORMATS,
  SHOP_REMARK_RESULT_FILE_KINDS,
  SHOP_REMARK_RESULT_FILE_MAX_BYTES,
  type ShopRemarkResultFileKind,
} from "@/types/shop-remarks"

const identity = z.object({
  kind: z.enum(SHOP_REMARK_RESULT_FILE_KINDS),
  fileName: z.string().trim().min(1).max(180).refine(
    (name) => !name.includes("/") && !name.includes("\\") &&
      Array.from(name).every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127),
    "Некорректное имя файла",
  ),
})

function matchesExtension({ kind, fileName }: { kind: ShopRemarkResultFileKind; fileName: string }) {
  const extension = fileName.toLowerCase().split(".").pop()
  return fileName.includes(".") && !!extension && SHOP_REMARK_RESULT_FILE_FORMATS[kind].extensions.includes(extension)
}

const formatIssue = { path: ["fileName"], message: "Для КД выберите PDF, для модели — STEP или STP" }

const uploadMetadata = identity.extend({
  sizeBytes: z.number().int().positive().max(SHOP_REMARK_RESULT_FILE_MAX_BYTES, "Размер файла не должен превышать 50 МБ"),
})

export const shopRemarkUploadMetadataSchema = uploadMetadata.strict().refine(matchesExtension, formatIssue)

export const shopRemarkResultUploadSchema = uploadMetadata.extend({
  version: z.number().int().positive(),
}).strict().refine(matchesExtension, formatIssue)

export const shopRemarkRegistrationUploadSchema = uploadMetadata.extend({
  requestId: z.string().uuid(),
}).strict().refine(matchesExtension, formatIssue)

const uploadedResultFile = identity.extend({
  revision: z.string().trim().min(1, "Укажите ревизию вложения").max(80, "Ревизия должна содержать не более 80 символов"),
  uploadId: z.string().uuid(),
}).strict().refine(matchesExtension, formatIssue)

export const shopRemarkFilesSchema = z.array(uploadedResultFile).max(2).refine(
  (files) => new Set(files.map(({ kind }) => kind)).size === files.length,
  "Можно приложить по одному файлу КД и модели",
)

export type ShopRemarkUploadMetadata = z.output<typeof shopRemarkUploadMetadataSchema>
export type UploadedShopRemarkFile = z.output<typeof uploadedResultFile>
