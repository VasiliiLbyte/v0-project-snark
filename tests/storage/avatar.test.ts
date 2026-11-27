// @vitest-environment node
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { GET as downloadAvatar } from "@/app/api/users/avatars/[id]/route"
import { POST as uploadAvatar } from "@/app/api/users/me/avatar/route"
import { generateAccessToken } from "@/lib/auth/tokens"
import { PROFILE_AVATAR_PATH, profileUpdateSchema } from "@/lib/validators/portal"

const { updateProfile } = vi.hoisted(() => ({ updateProfile: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/audit/log", () => ({ writeAuditLog: vi.fn() }))
vi.mock("@/lib/repositories/portal-repository.server", () => ({
  getPortalRepositoryServer: () => ({ updateProfile }),
}))

const userId = "00000000-0000-0000-0000-000000000001"
const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQI12P4z8DwHwAFgAI/ScLrtAAAAABJRU5ErkJggg==", "base64")

function authHeaders() {
  const token = generateAccessToken({ userId, email: "test@snark.ru", role: "department_head" })
  return { Authorization: `Bearer ${token}` }
}

function uploadRequest() {
  const body = new FormData()
  body.set("file", new Blob([bytes], { type: "image/png" }), "avatar.png")
  return new NextRequest("https://portal.snark.test/api/users/me/avatar", {
    method: "POST",
    headers: authHeaders(),
    body,
  })
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("USE_MOCK_DB", "false")
  vi.stubEnv("JWT_ACCESS_SECRET", "avatar-test-key")
  vi.stubEnv("S3_ENDPOINT", "http://rustfs:9000")
  vi.stubEnv("S3_PUBLIC_ENDPOINT", "https://files.snark.test")
  vi.stubEnv("S3_REGION", "us-east-1")
  vi.stubEnv("S3_BUCKET", "snark-portal")
  vi.stubEnv("S3_ACCESS_KEY_ID", "TESTACCESS")
  vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret")
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  updateProfile.mockReset()
})

it("persists the avatar in S3 and signs a fresh read URL only for an authenticated request", async () => {
  const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue(undefined)
  updateProfile.mockImplementation(async (_userId, { avatarUrl }) => ({
    fullName: "Тестовый сотрудник",
    initials: "ТС",
    roleTitle: "Руководитель отдела",
    department: "Тестовый отдел",
    phone: "",
    email: "test@snark.ru",
    office: "",
    presence: "office",
    vacations: [],
    avatarUrl,
  }))

  const uploaded = await uploadAvatar(uploadRequest())
  expect(uploaded.status).toBe(200)
  const { profile: { avatarUrl } } = await uploaded.json()
  expect(avatarUrl).toMatch(/^\/api\/users\/avatars\/[0-9a-f-]+$/)
  const id = avatarUrl.slice(PROFILE_AVATAR_PATH.length)
  const context = { params: Promise.resolve({ id }) }
  expect(updateProfile).toHaveBeenCalledWith(userId, { avatarUrl })
  expect(profileUpdateSchema.safeParse({ avatarUrl }).success).toBe(true)
  expect(send).toHaveBeenCalledOnce()
  const [put] = send.mock.calls[0]
  expect(put).toBeInstanceOf(PutObjectCommand)
  expect((put as PutObjectCommand).input).toMatchObject({
    Bucket: "snark-portal",
    Key: `avatars/${id}`,
    Body: bytes,
    ContentType: "image/png",
    CacheControl: "private, no-store",
  })

  const url = `https://portal.snark.test${avatarUrl}`
  const anonymous = await downloadAvatar(new NextRequest(url), context)
  expect(anonymous.status).toBe(401)
  expect(anonymous.headers.get("location")).toBeNull()

  const authorized = await downloadAvatar(new NextRequest(url, { headers: authHeaders() }), context)
  expect(authorized.status).toBe(307)
  expect(authorized.headers.get("cache-control")).toBe("private, no-store")
  const signed = new URL(authorized.headers.get("location")!)
  expect(signed.origin).toBe("https://files.snark.test")
  expect(signed.pathname).toBe(`/snark-portal/avatars/${id}`)
  expect(signed.searchParams.get("X-Amz-Expires")).toBe("300")
  expect(signed.searchParams.get("X-Amz-Signature")).toBeTruthy()
})

it("keeps the current profile when storage fails and returns a user-facing error", async () => {
  vi.spyOn(S3Client.prototype, "send").mockRejectedValue(new Error("storage details"))

  const response = await uploadAvatar(uploadRequest())

  expect(updateProfile).not.toHaveBeenCalled()
  expect(response.status).toBe(500)
  expect(await response.json()).toEqual({
    error: "Не удалось загрузить фото. Повторите попытку.",
    code: "INTERNAL_ERROR",
  })
})
