import "server-only"
import sharp from "sharp"
import { randomUUID } from "node:crypto"
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import type { ShopRemarkActor } from "@/lib/shop-remarks/access"
import { ShopRemarkError } from "@/lib/shop-remarks/policy"
import { matchesShopRemarkResultFileHeader } from "@/lib/shop-remarks/result-file-format"
import { getStorageConfig } from "@/lib/storage/config"
import { createS3Client, createS3SigningClient } from "@/lib/storage/s3-file-storage"
import type { ShopRemarkUploadMetadata, UploadedShopRemarkFile } from "@/lib/validators/shop-remark-result-files"
import {
  SHOP_REMARK_RESULT_FILE_FORMATS,
  shopRemarkFileType,
  SHOP_REMARK_RESULT_FILE_MAX_BYTES,
  type ShopRemarkFile,
  type ShopRemarkResultFileKind,
} from "@/types/shop-remarks"

const signedUrlTtl = 300

type UploadScope = { actor: ShopRemarkActor } & (
  | { stage: "registration"; requestId: string }
  | { stage: "result"; remarkId: string; version: number }
)

function resultFileStorage() {
  const config = getStorageConfig()
  if (!config.accessKeyId || !config.secretAccessKey || config.accessKeyId === "mock" ||
      config.accessKeyId.startsWith("replace-with-") || config.secretAccessKey.startsWith("replace-with-")) {
    throw new ShopRemarkError("Хранилище вложений замечаний недоступно", 503)
  }
  return config
}

function stagedObjectKey(scope: UploadScope, kind: ShopRemarkResultFileKind, uploadId: string) {
  const { actor } = scope
  const reference = scope.stage === "registration"
    ? `registration/${actor.id}/${scope.requestId}`
    : `${scope.remarkId}/${actor.id}/${scope.version}`
  return `shop-remarks/staging/${actor.departmentId}/${reference}/${kind}/${uploadId}`
}

function contentTypeFor(file: { kind: ShopRemarkResultFileKind; fileName: string }) {
  const type = shopRemarkFileType(file.kind, file.fileName)
  if (!type) throw new ShopRemarkError("Неподдерживаемый формат вложения", 400)
  return type
}

async function validDrawingImage(bytes: Uint8Array, contentType: string) {
  try {
    const image = sharp(bytes, { failOn: "warning" })
    const { format } = await image.metadata()
    if (contentType !== `image/${format}`) return false
    await image.resize(1, 1).toBuffer()
    return true
  } catch {
    return false
  }
}

export async function presignShopRemarkFileUpload(scope: UploadScope, input: ShopRemarkUploadMetadata) {
  const config = resultFileStorage()
  const uploadId = randomUUID()
  const contentType = contentTypeFor(input)
  const uploadUrl = await getSignedUrl(createS3SigningClient(config), new PutObjectCommand({
    Bucket: config.bucket,
    Key: stagedObjectKey(scope, input.kind, uploadId),
    ContentType: contentType,
    ContentLength: input.sizeBytes,
  }), { expiresIn: signedUrlTtl, signableHeaders: new Set(["content-type", "content-length"]) })
  return { uploadId, uploadUrl, contentType }
}

function removeObjects(client: S3Client, bucket: string, keys: string[]) {
  return Promise.allSettled(keys.map((key) => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))))
}

export async function discardShopRemarkFileObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return
  const config = resultFileStorage()
  await removeObjects(createS3Client(config), config.bucket, keys)
}

export interface PreparedShopRemarkFile extends ShopRemarkFile {
  objectKey: string
  stagingKey: string
}

export async function prepareShopRemarkFiles(
  scope: UploadScope, remarkId: string, files: UploadedShopRemarkFile[],
): Promise<PreparedShopRemarkFile[]> {
  if (files.length === 0) return []
  const config = resultFileStorage()
  const { bucket } = config
  const client = createS3Client(config)
  const copies = files.map(({ kind, fileName, revision, uploadId }) => {
    const id = randomUUID()
    return {
      id, kind, fileName, revision,
      objectKey: `shop-remarks/files/${scope.actor.departmentId}/${remarkId}/${id}`,
      stagingKey: stagedObjectKey(scope, kind, uploadId),
    }
  })

  try {
    const results: PreparedShopRemarkFile[] = []
    for (const file of copies) {
      const source = { Bucket: bucket, Key: file.stagingKey }
      const format = SHOP_REMARK_RESULT_FILE_FORMATS[file.kind]
      const contentType = contentTypeFor(file)
      const { ContentLength, ContentType, ETag } = await client.send(new HeadObjectCommand(source))
      if (!ContentLength || ContentLength > SHOP_REMARK_RESULT_FILE_MAX_BYTES) {
        throw new ShopRemarkError("Размер вложения должен быть больше нуля и не превышать 50 МБ", 400)
      }
      if (!ETag || ContentType !== contentType) {
        throw new ShopRemarkError(`Файл ${format.label} не соответствует выбранному формату`, 400)
      }

      // Decode images for validation but keep the original drawing bytes in storage.
      const isImage = contentType.startsWith("image/")
      const sample = await client.send(new GetObjectCommand({
        ...source, IfMatch: ETag, Range: isImage ? undefined : "bytes=0-1023",
      }))
      const bytes = await sample.Body?.transformToByteArray()
      const valid = bytes && (isImage
        ? await validDrawingImage(bytes, contentType)
        : matchesShopRemarkResultFileHeader(file.kind, bytes))
      if (!valid) {
        throw new ShopRemarkError(`Файл ${format.label} не соответствует выбранному формату`, 400)
      }

      // The copied key is never writable using the browser's signed upload URL.
      await client.send(new CopyObjectCommand({
        Bucket: bucket,
        Key: file.objectKey,
        CopySource: `${bucket}/${file.stagingKey}`,
        CopySourceIfMatch: ETag,
        MetadataDirective: "REPLACE",
        ContentType: contentType,
        CacheControl: "private, no-store",
      }))
      results.push({ ...file, sizeBytes: ContentLength })
    }
    return results
  } catch (error) {
    await removeObjects(client, bucket, copies.map(({ objectKey }) => objectKey))
    if (error instanceof ShopRemarkError) throw error
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    if (status === 404 || status === 412) {
      throw new ShopRemarkError("Загрузите вложение заново и повторите сохранение", 400)
    }
    throw new ShopRemarkError("Не удалось сохранить вложения. Повторите попытку", 503)
  }
}

export async function shopRemarkFileDownloadUrl(file: { objectKey: string; fileName: string; kind: ShopRemarkResultFileKind }) {
  const config = resultFileStorage()
  const fileName = encodeURIComponent(file.fileName.toWellFormed()).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)
  return getSignedUrl(createS3SigningClient(config), new GetObjectCommand({
    Bucket: config.bucket,
    Key: file.objectKey,
    ResponseContentDisposition: `attachment; filename*=UTF-8''${fileName}`,
    ResponseContentType: contentTypeFor(file),
    ResponseCacheControl: "private, no-store",
  }), { expiresIn: signedUrlTtl })
}
