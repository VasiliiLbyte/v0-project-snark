import { afterEach, describe, expect, it, vi } from "vitest"
import { createS3Client, s3FileStorage } from "@/lib/storage/s3-file-storage"

afterEach(() => vi.unstubAllEnvs())

function configureStorage(publicEndpoint: string | undefined) {
  vi.stubEnv("S3_ENDPOINT", "http://rustfs:9000")
  vi.stubEnv("S3_PUBLIC_ENDPOINT", publicEndpoint)
  vi.stubEnv("S3_BUCKET", "snark-portal")
  vi.stubEnv("S3_REGION", "us-east-1")
  vi.stubEnv("S3_ACCESS_KEY_ID", "TESTACCESS")
  vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret")
}

describe("S3 endpoints", () => {
  it("signs browser URLs for HTTPS while server operations use the internal host", async () => {
    configureStorage("https://files.snark.test")
    const client = createS3Client()
    try {
      const internal = await client.config.endpoint?.()
      expect(internal?.hostname).toBe("rustfs")

      const input = { objectKey: "portal-feedback/staging/example", contentType: "image/png", expiresInSeconds: 300 }
      const upload = new URL((await s3FileStorage.getPresignedUploadUrl(input)).uploadUrl)
      const download = new URL(await s3FileStorage.getPreviewUrl(input.objectKey))
      for (const url of [upload, download]) {
        expect(url.origin).toBe("https://files.snark.test")
        expect(url.pathname).toBe("/snark-portal/portal-feedback/staging/example")
        expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy()
      }
    } finally {
      client.destroy()
    }
  })

  it("uses the configured internal endpoint when no browser endpoint is set", async () => {
    configureStorage(undefined)
    expect(new URL(await s3FileStorage.getPreviewUrl("a.png")).origin).toBe("http://rustfs:9000")
  })
})
