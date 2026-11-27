import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { isMockDb } from "@/lib/config/mode"
import { getStorageConfig } from "@/lib/storage/config"
import { createS3Client, createS3SigningClient } from "@/lib/storage/s3-file-storage"
import { PROFILE_AVATAR_PATH } from "@/lib/validators/portal"

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])
const MAX_BYTES = 5 * 1024 * 1024

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
}

export function validateAvatarFile(file: File): string | null {
  if (!ALLOWED_TYPES.has(file.type)) {
    return "Поддерживаются только JPG, PNG, WEBP и GIF"
  }
  if (file.size > MAX_BYTES) {
    return "Размер файла не должен превышать 5 МБ"
  }
  return null
}

export async function saveAvatarFile(file: File): Promise<string> {
  const id = randomUUID()
  const body = Buffer.from(await file.arrayBuffer())
  if (isMockDb()) {
    const fileName = `${id}.${EXT_BY_TYPE[file.type]}`
    const dir = path.join(process.cwd(), "public", "uploads", "avatars")
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, fileName), body)
    return `/uploads/avatars/${fileName}`
  }

  const config = getStorageConfig()
  const client = createS3Client(config)
  try {
    await client.send(new PutObjectCommand({
      Bucket: config.bucket,
      Key: `avatars/${id}`,
      Body: body,
      ContentType: file.type,
      CacheControl: "private, no-store",
    }))
  } finally {
    client.destroy()
  }
  return `${PROFILE_AVATAR_PATH}${id}`
}

export async function getAvatarDownloadUrl(id: string): Promise<string> {
  const config = getStorageConfig()
  const client = createS3SigningClient(config)
  try {
    return await getSignedUrl(client, new GetObjectCommand({
      Bucket: config.bucket,
      Key: `avatars/${id}`,
    }), { expiresIn: 300 })
  } finally {
    client.destroy()
  }
}
