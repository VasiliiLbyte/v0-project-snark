import "server-only"
import { randomUUID } from "node:crypto"
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import sharp from "sharp"
import { FeedbackError } from "@/lib/feedback/error"
import type { FeedbackCreateInput, FeedbackUploadInput } from "@/lib/validators/feedback"
import { getStorageConfig } from "@/lib/storage/config"
import { createS3Client, createS3SigningClient } from "@/lib/storage/s3-file-storage"
import { feedbackImageMaxBytes, feedbackImageMaxPixels, type FeedbackFileKind, type FeedbackImageType } from "@/types/feedback"

const signedTtl = 300

function storage() {
  const config = getStorageConfig()
  if (!config.accessKeyId || !config.secretAccessKey || config.accessKeyId === "mock" ||
      config.accessKeyId.startsWith("replace-with-") || config.secretAccessKey.startsWith("replace-with-")) {
    throw new FeedbackError("Хранилище вложений недоступно. Можно отправить обращение без изображений.", 503)
  }
  return config
}

function stagingKey(userId: string, requestId: string, kind: FeedbackFileKind, id: string) {
  return `portal-feedback/staging/${userId}/${requestId}/${kind}/${id}`
}

export async function presignFeedbackUpload(userId: string, input: FeedbackUploadInput) {
  const config = storage()
  const id = randomUUID()
  const uploadUrl = await getSignedUrl(createS3SigningClient(config), new PutObjectCommand({
    Bucket: config.bucket,
    Key: stagingKey(userId, input.requestId, input.kind, id),
    ContentLength: input.sizeBytes,
    ContentType: input.contentType,
  }), { expiresIn: signedTtl, signableHeaders: new Set(["content-type", "content-length"]) })
  return { id, uploadUrl }
}

export async function normalizeFeedbackImage(bytes: Uint8Array, contentType: string) {
  if (!bytes.length || bytes.length > feedbackImageMaxBytes) {
    throw new FeedbackError("Размер изображения должен быть от 1 байта до 8 МБ", 400)
  }

  try {
    const input = sharp(bytes, { limitInputPixels: feedbackImageMaxPixels, failOn: "warning" })
    const { format, pages } = await input.metadata()
    if ((contentType !== "image/png" || format !== "png") &&
        (contentType !== "image/jpeg" || format !== "jpeg")) {
      throw new Error("Unsupported image format")
    }
    if (pages && pages > 1) throw new Error("Animated images are not supported")

    // Decode and re-encode to verify the image and strip embedded metadata.
    const rotated = input.rotate()
    let body = await (format === "png" ? rotated.png() : rotated.jpeg({ quality: 90 })).toBuffer()
    let normalizedType: FeedbackImageType = format === "png" ? "image/png" : "image/jpeg"
    if (body.length > feedbackImageMaxBytes && format === "png") {
      body = await rotated.flatten({ background: "#fff" }).jpeg({ quality: 85 }).toBuffer()
      normalizedType = "image/jpeg"
    }
    if (body.length <= feedbackImageMaxBytes) return { body, contentType: normalizedType }
  } catch {
    throw new FeedbackError("Приложите корректное изображение PNG или JPEG до 20 мегапикселей", 400)
  }
  throw new FeedbackError("Не удалось сохранить изображение в пределах 8 МБ", 400)
}

export interface PreparedFeedbackFile {
  id: string
  kind: FeedbackFileKind
  contentType: FeedbackImageType
  objectKey: string
  stagingKey: string
}

export async function discardFeedbackObjects(keys: string[]) {
  if (!keys.length) return
  const config = storage()
  const client = createS3Client(config)
  await Promise.allSettled(keys.map((key) => client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }))))
}

export async function prepareFeedbackFiles(
  userId: string, feedbackId: string, { requestId, files }: FeedbackCreateInput,
): Promise<PreparedFeedbackFile[]> {
  if (!files.length) return []
  const config = storage()
  const { bucket } = config
  const client = createS3Client(config)
  const prepared: PreparedFeedbackFile[] = []
  const finalKeys: string[] = []
  try {
    for (const { id: uploadId, kind } of files) {
      const key = stagingKey(userId, requestId, kind, uploadId)
      const source = { Bucket: bucket, Key: key }
      const head = await client.send(new HeadObjectCommand(source))
      if (!head.ContentLength || head.ContentLength > feedbackImageMaxBytes || !head.ContentType || !head.ETag) {
        throw new FeedbackError("Вложение не загружено или превышает 8 МБ", 400)
      }
      const object = await client.send(new GetObjectCommand({ ...source, IfMatch: head.ETag }))
      const bytes = await object.Body?.transformToByteArray()
      const { body, contentType } = await normalizeFeedbackImage(bytes ?? new Uint8Array(), head.ContentType)
      const id = randomUUID()
      const objectKey = `portal-feedback/files/${feedbackId}/${id}`
      finalKeys.push(objectKey)
      await client.send(new PutObjectCommand({
        Bucket: bucket, Key: objectKey, Body: body, ContentType: contentType, CacheControl: "private, no-store",
      }))
      prepared.push({ id, kind, contentType, objectKey, stagingKey: key })
    }
    return prepared
  } catch (error) {
    await discardFeedbackObjects(finalKeys).catch(() => null)
    if (error instanceof FeedbackError) throw error
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
    if (status === 404 || status === 412) {
      throw new FeedbackError("Вложение не найдено. Загрузите его заново.", 400)
    }
    throw new FeedbackError("Не удалось сохранить изображения. Повторите попытку.", 503)
  }
}

export async function getFeedbackImageUrl(objectKey: string, contentType: FeedbackImageType) {
  const config = storage()
  return getSignedUrl(createS3SigningClient(config), new GetObjectCommand({
    Bucket: config.bucket, Key: objectKey, ResponseContentType: contentType,
    ResponseCacheControl: "private, no-store",
  }), { expiresIn: signedTtl })
}
