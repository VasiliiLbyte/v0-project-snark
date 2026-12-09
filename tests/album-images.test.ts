// @vitest-environment node
import { expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { AuthError, requireAuth } from "@/lib/auth/request-auth"
import { active } from "@/lib/contact-network/server"
import { GET } from "@/app/api/documents/[documentId]/images/[id]/route"
import assembly from "@/lib/contact-network/problems/assembly.json"
import loads from "@/lib/contact-network/problems/loads.json"
import images from "@/lib/contact-network/images.json"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/contact-network/server", () => ({ active: vi.fn() }))
vi.mock("@/lib/auth/request-auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/request-auth")>()),
  requireAuth: vi.fn(() => ({ userId: "reader" })),
}))

it("декодирует PNG один раз, но проверяет сессию и активность при каждом обращении", async () => {
  const id = Object.keys(images)[0] as keyof typeof images
  const request = new NextRequest("http://localhost/")
  const get = (key: string) => GET(request, { params: Promise.resolve({ id: key, documentId: "contact-network" }) })
  const decode = vi.spyOn(Buffer, "from")
  try {
    for (let i = 0; i < 2; i++) {
      const result = await get(id)
      expect(result.status).toBe(200)
      expect(result.headers.get("cache-control")).toBe("private, max-age=31536000, immutable")
      expect(result.headers.get("content-type")).toBe("image/png")
      expect((await result.arrayBuffer()).byteLength).toBeGreaterThan(0)
    }
    expect(decode.mock.calls.filter(([value]) => value === images[id])).toHaveLength(1)
  } finally {
    decode.mockRestore()
  }
  vi.mocked(active).mockRejectedValueOnce(new AuthError("Нет доступа", 403, "FORBIDDEN"))
  const forbidden = await get(id)
  vi.mocked(requireAuth).mockImplementationOnce(() => {
    throw new AuthError("Войдите", 401, "UNAUTHORIZED")
  })
  const results = [forbidden, await get(id), await get("missing")]
  expect(results.map((r) => r.status)).toEqual([403, 401, 404])
  for (const result of results) expect(result.headers.get("cache-control")).toBe("private, no-store")
  expect(active).toHaveBeenCalledTimes(4)
})

it("отдаёт JPEG с правильным типом и проверяет принадлежность рисунка документу даже после кэширования", async () => {
  const id = Object.entries(assembly.images).find(
    ([key, value]) => value.startsWith("/9j/") && !Object.hasOwn(loads.images, key),
  )![0]
  const get = (documentId: string) =>
    GET(new NextRequest("http://localhost/"), { params: Promise.resolve({ id, documentId }) })
  const jpeg = await get("assembly")
  expect(jpeg.headers.get("content-type")).toBe("image/jpeg")
  expect((await get("loads")).status).toBe(404)
})
