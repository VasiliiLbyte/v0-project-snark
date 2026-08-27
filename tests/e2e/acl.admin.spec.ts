import { test, expect } from "@playwright/test"
import { apiAs, storageStateFor } from "./helpers/auth"

const FORBIDDEN_TEXT = "Недостаточно прав доступа"

/**
 * ACK-сетка: модуль «Админ-панель» (/admin*).
 * Граница: middleware (страницы) + requireRole (API).
 * - /admin и /admin/vacations: admin + hr_manager.
 * - /admin/tickets и /api/admin/users: только admin.
 * - employee: 403 на всех /admin*.
 */
test.describe("ACL /admin — admin (позитив)", () => {
  test.use({ storageState: storageStateFor("admin") })

  test("admin: /admin открывается (200)", async ({ page }) => {
    const response = await page.goto("/admin")
    expect(response?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Панель администратора" })).toBeVisible()
  })

  test("admin: /admin/vacations открывается (200)", async ({ page }) => {
    const response = await page.goto("/admin/vacations")
    expect(response?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Заявки на отпуск" })).toBeVisible()
  })

  test("admin: /admin/tickets открывается (200)", async ({ page }) => {
    const response = await page.goto("/admin/tickets")
    expect(response?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Заявки" })).toBeVisible()
  })

  test("admin: GET /api/admin/users → 200 (список пользователей)", async ({ request }) => {
    const response = await request.get("/api/admin/users")
    expect(response.status()).toBe(200)
    const body = await response.json()
    expect(Array.isArray(body.items ?? body)).toBe(true)
  })
})

test.describe("ACL /admin — hr_manager", () => {
  test.use({ storageState: storageStateFor("hr_manager") })

  test("hr_manager: /admin открывается (200)", async ({ page }) => {
    const response = await page.goto("/admin")
    expect(response?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Панель администратора" })).toBeVisible()
  })

  test("hr_manager: /admin/vacations открывается (200)", async ({ page }) => {
    const response = await page.goto("/admin/vacations")
    expect(response?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Заявки на отпуск" })).toBeVisible()
  })

  test("hr_manager: /admin/tickets → редирект на /admin (раздел только для admin)", async ({ page }) => {
    await page.goto("/admin/tickets")
    await expect(page).toHaveURL(/\/admin$/)
  })

  test("hr_manager: GET /api/admin/users → 403 (только admin)", async ({ request }) => {
    const api = await apiAs(request, "hr_manager")
    try {
      const response = await api.get("/api/admin/users")
      expect(response.status()).toBe(403)
    } finally {
      await api.dispose()
    }
  })
})

test.describe("ACL /admin — employee (негатив)", () => {
  test.use({ storageState: storageStateFor("employee") })

  for (const path of ["/admin", "/admin/vacations", "/admin/tickets", "/admin/users"]) {
    test(`employee: ${path} → 403 HTML /forbidden (middleware A-6)`, async ({ page }) => {
      const response = await page.goto(path)
      expect(response?.status()).toBe(403)
      await expect(page.getByRole("heading", { name: FORBIDDEN_TEXT })).toBeVisible()
      expect(await response?.text()).toContain(FORBIDDEN_TEXT)
    })
  }

  test("employee: GET /api/admin/vacations → 403", async ({ request }) => {
    const api = await apiAs(request, "employee")
    try {
      const response = await api.get("/api/admin/vacations")
      expect(response.status()).toBe(403)
    } finally {
      await api.dispose()
    }
  })

  test("employee: GET /api/admin/tickets → 403", async ({ request }) => {
    const api = await apiAs(request, "employee")
    try {
      const response = await api.get("/api/admin/tickets")
      expect(response.status()).toBe(403)
    } finally {
      await api.dispose()
    }
  })
})
