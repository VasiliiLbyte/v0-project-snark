import { test, expect } from "@playwright/test"
import {
  credentialsFor,
  loginViaApi,
  loginViaUi,
  apiWithoutAuth,
} from "./helpers/auth"

/**
 * Сквозные сценарии авторизации (без storageState — проверяем сам флоу).
 */
test.describe("Сквозные сценарии авторизации", () => {
  test("login через UI (employee) → /dashboard, h1 виден", async ({ page }) => {
    await loginViaUi(page, credentialsFor("employee"))
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible()
  })

  test("неверный пароль → текст ошибки на /login", async ({ page }) => {
    const { email } = credentialsFor("employee")
    await page.goto("/login")
    await expect(page.getByRole("heading", { name: "Вход в корпоративный портал" })).toBeVisible()
    await page.locator("#email").fill(email)
    await page.locator("#password").fill("wrong-password-42")
    await expect(page.locator("#email")).toHaveValue(email)
    await page.getByRole("button", { name: "Войти" }).click()
    await expect(page.getByText("Неверный email или пароль")).toBeVisible()
  })

  test("logout → куки сброшены, /api/tasks → 401, / страница ведёт на /login", async ({
    page,
    request,
  }) => {
    await loginViaApi(page.context(), credentialsFor("employee"))
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible()

    await page.getByRole("button", { name: /Выйти/ }).click()
    await expect(page).toHaveURL(/\/login/)

    const api = await apiWithoutAuth(request)
    try {
      const response = await api.get("/api/tasks")
      expect(response.status()).toBe(401)
    } finally {
      await api.dispose()
    }
  })

  test("401 без куки (API) + редирект на /login (страницы)", async ({ page, request }) => {
    const api = await apiWithoutAuth(request)
    try {
      expect((await api.get("/api/tasks")).status()).toBe(401)
      expect((await api.get("/api/users/me")).status()).toBe(401)
    } finally {
      await api.dispose()
    }

    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login/)
  })

  test("refresh: POST /api/auth/refresh после логина → 200 с user'ом", async ({ page }) => {
    await loginViaApi(page.context(), credentialsFor("hr_manager"))
    await page.goto("/dashboard")

    const response = await page.request.post("/api/auth/refresh")
    expect(response.status()).toBe(200)
    const body = await response.json()
    expect(body.user).toBeTruthy()
  })

  test("запрос страницы восстанавливает доступ по refresh-cookie", async ({ page }) => {
    await loginViaApi(page.context(), credentialsFor("employee"))
    await page.context().clearCookies({ name: "access_token" })

    const response = await page.request.get("/dashboard", { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    const restored = await page.context().cookies()
    expect(restored.map(({ name }) => name)).toContain("access_token")
    expect(restored.map(({ name }) => name)).toContain("refresh_token")
  })
})
