import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import { feedbackCreateSchema, feedbackPathSchema, feedbackUploadSchema } from "@/lib/validators/feedback"
import { feedbackImageMaxBytes } from "@/types/feedback"

describe("portal feedback validation", () => {
  it("keeps only an internal pathname", () => {
    expect(feedbackPathSchema.safeParse("/news/123").success).toBe(true)
    for (const path of ["https://example.com", "//example.com", "/news?token=1", "/path#token",
      "/%2fexample.com", "/foo/../bar", "/%2e%2e/bar", "/a%0ab", "/\\example.com"]) {
      expect(feedbackPathSchema.safeParse(path).success, path).toBe(false)
    }
  })

  it("allows two different attachment slots and requires a description", () => {
    const input = {
      requestId: randomUUID(), kind: "idea", description: " Предложение ", pagePath: "/profile",
      files: [{ id: randomUUID(), kind: "screenshot" }, { id: randomUUID(), kind: "upload" }],
    }
    expect(feedbackCreateSchema.parse(input).description).toBe("Предложение")
    expect(feedbackCreateSchema.safeParse({ ...input, description: " " }).success).toBe(false)
    expect(feedbackCreateSchema.safeParse({ ...input, files: [input.files[0], input.files[0]] }).success).toBe(false)
  })

  it("validates image formats and size before signing", () => {
    const input = { requestId: randomUUID(), kind: "upload", contentType: "image/png", sizeBytes: feedbackImageMaxBytes }
    expect(feedbackUploadSchema.safeParse(input).success).toBe(true)
    expect(feedbackUploadSchema.safeParse({ ...input, contentType: "image/svg+xml" }).success).toBe(false)
    expect(feedbackUploadSchema.safeParse({ ...input, sizeBytes: feedbackImageMaxBytes + 1 }).success).toBe(false)
  })
})
