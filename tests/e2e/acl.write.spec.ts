import { test, expect } from "@playwright/test"
import { apiWithoutAuth } from "./helpers/auth"
import { setupAclWriteFixtures, type AclWriteFixtures } from "./helpers/acl-write"

/**
 * Mutation-ACL: employee не пишет в чужие задачи/каналы; assignee — PATCH/comment OK,
 * DELETE → 403. Chat non-member → 403 (не 404).
 *
 * T7: POST participants as assignee → 200 (код в tasks.repository); тикет-таблица 403 — расхождение.
 */
test.describe("ACL write — mutation matrix", () => {
  let fx: AclWriteFixtures

  test.beforeAll(async () => {
    fx = await setupAclWriteFixtures()
  })

  test.afterAll(async () => {
    await fx?.disposeAll()
  })

  test("T1: PATCH чужой задачи → 404 NOT_FOUND", async () => {
    const response = await fx.employeeApi.patch(`/api/tasks/${fx.foreignTaskId}`, {
      data: { title: `ACL-hack ${Date.now()}` },
    })
    expect(response.status()).toBe(404)
    const body = (await response.json()) as { code?: string }
    expect(body.code).toBe("NOT_FOUND")
  })

  test("T2: POST comment на чужую задачу → 404", async () => {
    const response = await fx.employeeApi.post(`/api/tasks/${fx.foreignTaskId}/comments`, {
      data: { body: `ACL comment foreign ${Date.now()}` },
    })
    expect(response.status()).toBe(404)
  })

  test("T3: DELETE чужой задачи → 404", async () => {
    const response = await fx.employeeApi.delete(`/api/tasks/${fx.foreignTaskId}`)
    expect(response.status()).toBe(404)
  })

  test("T4: PATCH owned (assignee) → 200", async () => {
    const response = await fx.employeeApi.patch(`/api/tasks/${fx.ownedTaskId}`, {
      data: { priority: "high" },
    })
    expect(response.status()).toBe(200)
  })

  test("T5: POST comment на owned → 201", async () => {
    const response = await fx.employeeApi.post(`/api/tasks/${fx.ownedTaskId}/comments`, {
      data: { body: `ACL comment owned ${Date.now()}` },
    })
    expect(response.status()).toBe(201)
  })

  test("T6: DELETE owned (assignee, не creator) → 403 FORBIDDEN", async () => {
    const response = await fx.employeeApi.delete(`/api/tasks/${fx.ownedTaskId}`)
    expect(response.status()).toBe(403)
    const body = (await response.json()) as { code?: string }
    expect(body.code).toBe("FORBIDDEN")
  })

  test("T7: POST participants на owned (assignee) → 200", async () => {
    const response = await fx.employeeApi.post(`/api/tasks/${fx.ownedTaskId}/participants`, {
      data: { userId: fx.adminUserId, role: "watcher" },
    })
    expect(response.status()).toBe(200)
  })

  test("C1: POST message в чужой канал → 403", async () => {
    const response = await fx.employeeApi.post(
      `/api/chat/channels/${fx.foreignChannelId}/messages`,
      { data: { body: `ACL chat foreign ${Date.now()}` } }
    )
    expect(response.status()).toBe(403)
  })

  test("C2: GET messages чужого канала → 403", async () => {
    const response = await fx.employeeApi.get(
      `/api/chat/channels/${fx.foreignChannelId}/messages`
    )
    expect(response.status()).toBe(403)
  })

  test("C3: POST message на random UUID → 403", async () => {
    const randomId = crypto.randomUUID()
    const response = await fx.employeeApi.post(`/api/chat/channels/${randomId}/messages`, {
      data: { body: `ACL chat random ${Date.now()}` },
    })
    expect(response.status()).toBe(403)
  })

  test("R1: PATCH без cookies → 401", async ({ request }) => {
    const api = await apiWithoutAuth(request)
    try {
      const response = await api.patch(`/api/tasks/${fx.foreignTaskId}`, {
        data: { title: "no-auth" },
      })
      expect(response.status()).toBe(401)
    } finally {
      await api.dispose()
    }
  })
})
