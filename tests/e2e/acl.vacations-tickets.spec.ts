import { test, expect } from "@playwright/test"
import { apiAs, storageStateFor } from "./helpers/auth"

/**
 * Отпуска (vacations) и Заявки в поддержку (tickets).
 * - Пользователи имеют доступ к API отпусков и к своим заявкам в поддержку.
 * - Административные страницы и API доступны администратору.
 */
test.describe("Отпуска (vacations)", () => {
  test.describe("руководитель отдела", () => {
    test.use({ storageState: storageStateFor("department_head") })

    test("GET /api/vacations → 200", async ({ request }) => {
      const response = await request.get("/api/vacations")
      expect(response.status()).toBe(200)
    })

    test("GET /api/vacations/balance → 200", async ({ request }) => {
      const response = await request.get("/api/vacations/balance")
      expect(response.status()).toBe(200)
    })

    test("/profile — раздел «Отпуск» скрыт", async ({ page }) => {
      await page.goto("/profile")
      await expect(page.getByRole("button", { name: "Отпуск", exact: true })).toHaveCount(0)
      await expect(page.getByRole("button", { name: "В отпуске", exact: true })).toBeVisible()
    })

    test("руководитель отдела: GET /api/admin/vacations → 403", async ({ request }) => {
      const api = await apiAs(request, "department_head")
      try {
        const response = await api.get("/api/admin/vacations")
        expect(response.status()).toBe(403)
      } finally {
        await api.dispose()
      }
    })
  })


})

test.describe("Заявки в поддержку (tickets)", () => {
  test.describe("department_head", () => {
    test.use({ storageState: storageStateFor("department_head") })

    test("/support → 200, заголовок «Поддержка»", async ({ page }) => {
      const response = await page.goto("/support")
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("heading", { name: "Поддержка" })).toBeVisible()
    })

    test("GET /api/tickets → 200", async ({ request }) => {
      const response = await request.get("/api/tickets?limit=10")
      expect(response.status()).toBe(200)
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

  test.describe("admin", () => {
    test.use({ storageState: storageStateFor("admin") })

    test("admin: GET /api/admin/tickets → 200", async ({ request }) => {
      const response = await request.get("/api/admin/tickets")
      expect(response.status()).toBe(200)
    })
  })
})
