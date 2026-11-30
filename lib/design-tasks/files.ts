import "server-only"
import { randomUUID } from "node:crypto"
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { DesignTaskError } from "@/lib/design-tasks/policy"
import { getStorageConfig } from "@/lib/storage/config"
import { createS3Client, createS3SigningClient } from "@/lib/storage/s3-file-storage"
import { DESIGN_TASK_FILE_CONTENT_TYPE, DESIGN_TASK_MAX_FILE_BYTES, type DesignTaskFile } from "@/types/design-tasks"

export interface DesignTaskUploadScope {
  userId: string
  requestId: string
  taskId?: string
}

export interface PreparedDesignTaskFile extends DesignTaskFile {
  objectKey: string
  stagingKey: string
}

function storageConfig() {
  const config = getStorageConfig()
  if (!config.accessKeyId || !config.secretAccessKey || config.accessKeyId === "mock" ||
    config.accessKeyId.startsWith("replace-with-") || config.secretAccessKey.startsWith("replace-with-")) {
    throw new DesignTaskError("Хранилище файлов недоступно", 503)
  }
  return config
}

function stagingKey({ userId, requestId, taskId }: DesignTaskUploadScope, id: string) {
  return `design-tasks/staging/${userId}/${taskId ?? "new"}/${requestId}/${id}`
}

export async function presignDesignTaskFile(scope: DesignTaskUploadScope, size: number) {
  const config = storageConfig()
  const client = createS3SigningClient(config)
  const uploadId = randomUUID()
  try {
    const url = await getSignedUrl(client, new PutObjectCommand({
      Bucket: config.bucket, Key: stagingKey(scope, uploadId), ContentLength: size, ContentType: DESIGN_TASK_FILE_CONTENT_TYPE,
    }), { expiresIn: 300, signableHeaders: new Set(["content-type", "content-length"]) })
    return { uploadId, url }
  } finally {
    client.destroy()
  }
}

export async function discardDesignTaskFiles(keys: string[]) {
  if (!keys.length) return
  const config = storageConfig()
  const client = createS3Client(config)
  try {
    await Promise.allSettled(keys.map((Key) => client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key }))))
  } finally {
    client.destroy()
  }
}

export async function prepareDesignTaskFiles(scope: DesignTaskUploadScope, taskId: string,
  files: { uploadId: string; name: string }[]): Promise<PreparedDesignTaskFile[]> {
  if (!files.length) return []
  const config = storageConfig()
  const client = createS3Client(config)
  const attempted: string[] = []
  try {
    const prepared: PreparedDesignTaskFile[] = []
    for (const file of files) {
      const source = stagingKey(scope, file.uploadId)
      const { ContentLength, ContentType, ETag } = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: source }))
      if (!ContentLength || ContentLength > DESIGN_TASK_MAX_FILE_BYTES || ContentType !== DESIGN_TASK_FILE_CONTENT_TYPE || !ETag) {
        throw new DesignTaskError("Загрузите файл размером от 1 байта до 50 МБ")
      }
      const id = randomUUID()
      const objectKey = `design-tasks/files/${taskId}/${id}`
      attempted.push(objectKey)
      await client.send(new CopyObjectCommand({
        Bucket: config.bucket, Key: objectKey, CopySource: `${config.bucket}/${source}`, CopySourceIfMatch: ETag,
        MetadataDirective: "REPLACE", ContentType: DESIGN_TASK_FILE_CONTENT_TYPE, CacheControl: "private, no-store",
      }))
      prepared.push({ id, name: file.name, size: ContentLength, objectKey, stagingKey: source })
    }
    return prepared
  } catch (error) {
    await discardDesignTaskFiles(attempted).catch(() => null)
    if (error instanceof DesignTaskError) throw error
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    if (status === 404 || status === 412) throw new DesignTaskError("Загрузите вложение заново")
    throw new DesignTaskError("Не удалось сохранить вложения. Повторите попытку", 503)
  } finally {
    client.destroy()
  }
}

export async function getDesignTaskDownloadUrl(file: { name: string; objectKey: string }) {
  const config = storageConfig()
  const client = createS3SigningClient(config)
  const name = encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)
  try {
    return await getSignedUrl(client, new GetObjectCommand({
      Bucket: config.bucket, Key: file.objectKey, ResponseContentType: DESIGN_TASK_FILE_CONTENT_TYPE,
      ResponseContentDisposition: `attachment; filename*=UTF-8''${name}`, ResponseCacheControl: "private, no-store",
    }), { expiresIn: 300 })
  } finally {
    client.destroy()
  }
}
