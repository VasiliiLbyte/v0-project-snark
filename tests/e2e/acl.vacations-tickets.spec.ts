import { test, expect } from "@playwright/test"
import { apiAs, storageStateFor } from "./helpers/auth"

/**
 * Отпуска (vacations) и Заявки в поддержку (tickets).
 * - Сотрудник: пользовательский контур — /profile вкладка «Отпуск», GET /api/vacations,
 *   GET /api/vacations/balance, /support, GET /api/tickets.
 * - HR/admin: админский контур /admin/vacations (+API admin|hr).
 * - Admin: /admin/tickets (+API — только admin).
 * - Employee: 403 на админских API.
 */
test.describe("Отпуска (vacations)", () => {
  test.describe("employee — пользовательский контур", () => {
    test.use({ storageState: storageStateFor("employee") })

    test("GET /api/vacations → 200", async ({ request }) => {
      const response = await request.get("/api/vacations")
      expect(response.status()).toBe(200)
    })

    test("GET /api/vacations/balance → 200", async ({ request }) => {
      const response = await request.get("/api/vacations/balance")
      expect(response.status()).toBe(200)
    })

    test("/profile — вкладка «Отпуск» доступна", async ({ page }) => {
      await page.goto("/profile")
      await page.getByRole("button", { name: "Отпуск", exact: true }).click()
      await expect(page.getByText("Остаток дней")).toBeVisible()
    })

    test("employee: GET /api/admin/vacations → 403", async ({ request }) => {
      const api = await apiAs(request, "employee")
      try {
        const response = await api.get("/api/admin/vacations")
        expect(response.status()).toBe(403)
      } finally {
        await api.dispose()
      }
    })
  })

  test.describe("hr_manager — админский контур", () => {
    test.use({ storageState: storageStateFor("hr_manager") })

    test("hr_manager: GET /api/admin/vacations → 200 (роль допущена)", async ({ request }) => {
      const response = await request.get("/api/admin/vacations")
      expect(response.status()).toBe(200)
    })
  })
})

test.describe("Заявки в поддержку (tickets)", () => {
  test.describe("employee", () => {
    test.use({ storageState: storageStateFor("employee") })

    test("/support → 200, заголовок «Поддержка»", async ({ page }) => {
      const response = await page.goto("/support")
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("heading", { name: "Поддержка" })).toBeVisible()
    })

    test("GET /api/tickets → 200", async ({ request }) => {
      const response = await request.get("/api/tickets?limit=10")
      expect(response.status()).toBe(200)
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

  test.describe("admin", () => {
    test.use({ storageState: storageStateFor("admin") })

    test("admin: GET /api/admin/tickets → 200", async ({ request }) => {
      const response = await request.get("/api/admin/tickets")
      expect(response.status()).toBe(200)
    })
  })
})
