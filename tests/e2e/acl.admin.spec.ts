import { test, expect } from "@playwright/test"
import { apiAs, storageStateFor } from "./helpers/auth"

const FORBIDDEN_TEXT = "Недостаточно прав доступа"

/**
 * ACK-сетка: модуль «Админ-панель» (/admin*).
 * Граница: middleware (страницы) + requireRole (API).
 * - Администратор открывает административный контур.
 * - Руководитель отдела видит страницу запрета, административные API возвращают 403.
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

test.describe("ACL /admin — руководитель отдела (негатив)", () => {
  test.use({ storageState: storageStateFor("department_head") })

  for (const path of ["/admin", "/admin/vacations", "/admin/tickets", "/admin/users", "/admin/feedback"]) {
    test(`руководитель отдела: ${path} показывает страницу запрета`, async ({ page }) => {
      const response = await page.goto(path)
      await expect(page.getByRole("heading", { name: FORBIDDEN_TEXT })).toBeVisible()
      await expect(page.getByRole("link", { name: /^Админ-панель/ })).toHaveCount(0)
      expect(await response?.text()).toContain(FORBIDDEN_TEXT)
    })
  }

  test("руководитель отдела: GET /api/admin/vacations → 403", async ({ request }) => {
    const api = await apiAs(request, "department_head")
    try {
      const response = await api.get("/api/admin/vacations")
      expect(response.status()).toBe(403)
    } finally {
      await api.dispose()
    }
  })

  test("руководитель отдела: GET /api/admin/tickets → 403", async ({ request }) => {
    const api = await apiAs(request, "department_head")
    try {
      const response = await api.get("/api/admin/tickets")
      expect(response.status()).toBe(403)
    } finally {
      await api.dispose()
    }
  })
})
