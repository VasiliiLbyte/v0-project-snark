import { test, expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import {
  credentialsFor,
  loginViaApi,
  loginViaUi,
  apiWithoutAuth,
  e2eBaseURL,
} from "./helpers/auth"

/**
 * Сквозные сценарии авторизации (без storageState — проверяем сам флоу).
 */
test.describe("Сквозные сценарии авторизации", () => {
  test("руководитель отдела входит через форму и видит главную", async ({ page }) => {
    await loginViaUi(page, credentialsFor("department_head"))
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible()
  })

  test("неверный пароль → текст ошибки на /login", async ({ page }) => {
    const { email } = credentialsFor("department_head")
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
    await loginViaApi(page.context(), credentialsFor("department_head"))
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
    await loginViaApi(page.context(), credentialsFor("second_department_head"))
    await page.goto("/dashboard")

    const response = await page.request.post("/api/auth/refresh")
    expect(response.status()).toBe(200)
    const body = await response.json()
    expect(body.user).toBeTruthy()
  })

  test("запрос страницы восстанавливает доступ по refresh-cookie", async ({ page }) => {
    await loginViaApi(page.context(), credentialsFor("department_head"))
    await page.context().clearCookies({ name: "access_token" })

    const response = await page.request.get("/dashboard", { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    const restored = await page.context().cookies()
    expect(restored.map(({ name }) => name)).toContain("access_token")
    expect(restored.map(({ name }) => name)).toContain("refresh_token")
  })

  test("администратор выдаёт временный пароль, руководитель меняет его перед входом", async ({ browser }) => {
    test.setTimeout(60_000)
    const admin = await browser.newContext({ baseURL: e2eBaseURL() })
    const firstLogin = await browser.newContext({ baseURL: e2eBaseURL(), viewport: { width: 375, height: 812 } })
    const login = `onboarding-${randomUUID()}@snark.ru`
    const newPassword = randomUUID().slice(0, 8)
    let userId: string | undefined

    try {
      await loginViaApi(admin, credentialsFor("admin"))
      const withoutMiddleName = await admin.request.post("/api/admin/users", {
        data: { email: login, firstName: "Проверка", lastName: "Первыйвход", role: "department_head" },
      })
      expect(withoutMiddleName.status()).toBe(400)
      expect(await withoutMiddleName.json()).toMatchObject({ error: "Укажите отчество" })
      const adminPage = await admin.newPage()
      await adminPage.goto("/admin/users")
      await adminPage.getByRole("button", { name: "Создать пользователя", exact: true }).click()
      const form = adminPage.getByRole("dialog", { name: "Создать пользователя" })
      await form.getByLabel("Имя", { exact: true }).fill("Проверка")
      await form.getByLabel("Фамилия").fill("Первыйвход")
      await expect(form.getByLabel("Отчество")).toHaveAttribute("required", "")
      await form.getByLabel("Отчество").fill("Тестович")
      await form.getByLabel("Рабочий email (логин)").fill(login)
      await form.getByRole("combobox", { name: "Роль", exact: true }).click()
      await expect(adminPage.getByRole("option")).toHaveText(["Администратор", "Руководитель отдела"])
      await adminPage.getByRole("option", { name: "Руководитель отдела" }).click()
      const creation = adminPage.waitForResponse((response) =>
        response.url().endsWith("/api/admin/users") && response.request().method() === "POST",
      )
      await form.getByRole("button", { name: "Создать", exact: true }).click()
      const response = await creation
      expect(response.status()).toBe(201)
      const data = await response.json()
      userId = data.item.id
      expect(data.item).toMatchObject({ role: "department_head", middleName: "Тестович" })
      expect(response.headers()["cache-control"]).toContain("no-store")
      const temporaryPassword: string = data.credentials.temporaryPassword
      const credentials = adminPage.getByRole("dialog", { name: "Учётная запись создана" })
      await expect(credentials.getByText(login, { exact: true })).toBeVisible()
      await expect(credentials.getByText(temporaryPassword, { exact: true })).toBeVisible()
      await credentials.getByRole("button", { name: "Закрыть", exact: true }).last().click()

      const page = await firstLogin.newPage()
      await page.goto("/login")
      await page.getByLabel("Email", { exact: true }).fill(login)
      await page.getByLabel("Пароль", { exact: true }).fill(temporaryPassword)
      await page.getByRole("button", { name: "Войти", exact: true }).click()
      await expect(page).toHaveURL(/\/change-password$/)
      await expect(page.getByRole("heading", { name: "Смените временный пароль" })).toBeVisible()
      const shortPassword = newPassword.slice(0, -1)
      const invalidPassword = await firstLogin.request.post("/api/auth/change-password", {
        data: { password: shortPassword, confirmation: shortPassword },
      })
      expect(invalidPassword.status()).toBe(400)
      expect((await firstLogin.request.get("/api/users/me")).status()).toBe(401)
      expect((await firstLogin.request.post("/api/auth/refresh")).status()).toBe(401)
      expect((await firstLogin.request.get("/dashboard", { maxRedirects: 0 })).status()).toBe(307)

      await page.getByLabel("Новый пароль", { exact: true }).fill(temporaryPassword)
      await page.getByLabel("Повторите новый пароль").fill(temporaryPassword)
      await page.getByRole("button", { name: "Сохранить пароль и войти" }).click()
      await expect(page.getByText("Новый пароль должен отличаться от временного", { exact: true })).toBeVisible()

      await page.getByLabel("Новый пароль", { exact: true }).fill(newPassword)
      await page.getByLabel("Повторите новый пароль").fill(newPassword)
      await page.getByRole("button", { name: "Сохранить пароль и войти" }).click()
      await expect(page).toHaveURL(/\/dashboard$/)
      await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible()
      await expect(page.getByRole("region", { name: "Коллеги" }).getByText("В офисе", { exact: true }).first()).toBeVisible()
      await expect(page.getByRole("link", { name: /^Админ-панель/ })).toHaveCount(0)
      expect((await firstLogin.request.get("/api/admin/users")).status()).toBe(403)
      expect((await firstLogin.request.get("/api/tasks")).status()).toBe(200)
      await page.goto("/profile")
      await expect(page.getByRole("heading", { name: "Первыйвход Проверка Тестович", exact: true })).toBeVisible()
      expect((await firstLogin.request.post("/api/auth/login", { data: { email: login, password: temporaryPassword } })).status()).toBe(401)
      const subsequentLogin = await firstLogin.request.post("/api/auth/login", { data: { email: login, password: newPassword } })
      expect(subsequentLogin.status()).toBe(200)
      expect(await subsequentLogin.json()).toMatchObject({ role: "department_head" })
    } finally {
      await firstLogin.close()
      if (userId) await admin.request.delete(`/api/admin/users/${userId}`)
      await admin.close()
    }
  })
})
