import { test, expect } from "@playwright/test"
import { TEST_ACCOUNTS, apiWithoutAuth, storageStateFor, type TestAccount } from "./helpers/auth"

const ROLE_LOCALE: Record<TestAccount, string> = {
  admin: "администратор",
  second_department_head: "второй руководитель отдела",
  department_head: "руководитель отдела",
}

/**
 * Базовые модули Фазы 2: dashboard / tasks / chat / profile.
 * Доступны обеим ролям; негатив — отсутствие сессии (401 API, /login на страницах).
 */
for (const role of TEST_ACCOUNTS) {
  test.describe(`Базовые модули (позитив) — ${ROLE_LOCALE[role]}`, () => {
    test.use({ storageState: storageStateFor(role) })

    test("dashboard: /dashboard → 200, h1 виден", async ({ page }) => {
      const response = await page.goto("/dashboard")
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible()
      await expect(page.getByText(/^Версия портала \d+\.\d+\.\d+( · [0-9a-f]{7})?$/)).toBeVisible()
    })

    test("tasks: /tasks → 200, заголовок «Задачи»", async ({ page }) => {
      const response = await page.goto("/tasks")
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible()
    })

    test("chat: /chat → 200, заголовок «Чат»", async ({ page }) => {
      const response = await page.goto("/chat")
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("heading", { name: "Чат" })).toBeVisible()
    })

    test("profile: /profile → 200, main виден", async ({ page }) => {
      const response = await page.goto("/profile")
      expect(response?.status()).toBe(200)
      await expect(page.locator("main")).toBeVisible()
    })

    test("api: GET /api/tasks → 200", async ({ request }) => {
      const response = await request.get("/api/tasks?limit=10")
      expect(response.status()).toBe(200)
    })
  })
}

test.describe("Негатив: без сессии (401 API / редирект на /login)", () => {
  test("GET /api/tasks → 401", async ({ request }) => {
    const api = await apiWithoutAuth(request)
    try {
      const response = await api.get("/api/tasks")
      expect(response.status()).toBe(401)
    } finally {
      await api.dispose()
    }
  })

  test("GET /api/chat/channels → 401", async ({ request }) => {
    const api = await apiWithoutAuth(request)
    try {
      const response = await api.get("/api/chat/channels")
      expect(response.status()).toBe(401)
    } finally {
      await api.dispose()
    }
  })

  test("GET /api/users/me → 401", async ({ request }) => {
    const api = await apiWithoutAuth(request)
    try {
      const response = await api.get("/api/users/me")
      expect(response.status()).toBe(401)
    } finally {
      await api.dispose()
    }
  })

  test("страница /tasks без сессии → редирект на /login", async ({ page }) => {
    await page.goto("/tasks")
    await expect(page).toHaveURL(/\/login/)
    await expect(
      page.getByRole("heading", { name: "Вход в корпоративный портал" })
    ).toBeVisible()
  })

  test("корень / без сессии → /login (через redirect /dashboard)", async ({ page }) => {
    await page.goto("/")
    await expect(page).toHaveURL(/\/login/)
  })
})
