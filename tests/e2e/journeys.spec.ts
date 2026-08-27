import { test, expect } from "@playwright/test"
import { storageStateFor, credentialsFor, loginViaApi } from "./helpers/auth"
import { loginDemoContext } from "./helpers/chat"
import { workingVacationRange } from "./helpers/dates"
import { expectToast } from "./helpers/toast"

test.describe("Product journey — задачи", () => {
  test.use({ storageState: storageStateFor("employee") })

  test.beforeEach(async ({ context }) => {
    await loginViaApi(context, credentialsFor("employee"))
  })

  test("create → статус «В работе» → комментарий", async ({ page }) => {
    const stamp = Date.now()
    const title = `E2E задача ${stamp}`
    const comment = `E2E комментарий ${stamp}`

    await page.goto("/tasks")
    await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible()

    await page.locator("#task-title").fill(title)
    await page.getByRole("button", { name: "Поставить задачу" }).click()

    await expectToast(page, "Задача создана")
    await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]+/)

    await page.getByRole("button", { name: "Начать" }).click()
    await expect(page.getByText("В работе").first()).toBeVisible()

    await page.getByPlaceholder("Комментарий...").fill(comment)
    await page
      .locator("div")
      .filter({ has: page.getByRole("heading", { name: "Комментарии" }) })
      .getByRole("button", { name: "Отправить" })
      .click()
    await expect(page.getByText(comment)).toBeVisible()
  })
})

test.describe("Product journey — чат + SSE", () => {
  test.setTimeout(60_000)

  test("DM через UI + доставка сообщения без reload (SSE)", async ({ browser }) => {
    test.setTimeout(90_000)
    const stamp = Date.now()
    const msg = `E2E SSE ${stamp}`

    const contextA = await browser.newContext({ storageState: storageStateFor("employee") })
    const contextB = await browser.newContext()
    await loginViaApi(contextA, credentialsFor("employee"))
    await loginDemoContext(contextB)

    const pageA = await contextA.newPage()
    const pageB = await contextB.newPage()

    try {
      const sseReady = pageB.waitForResponse(
        (response) => response.url().includes("/api/chat/events") && response.ok(),
        { timeout: 20_000 }
      )
      await pageB.goto("/chat")
      await sseReady

      await pageA.goto("/chat")
      await expect(pageA.getByRole("heading", { name: "Чат" })).toBeVisible()
      await pageA.locator("#employee-search").fill("Иванов")

      const directReady = pageA.waitForResponse(
        (response) => response.url().includes("/api/chat/direct") && response.ok(),
        { timeout: 20_000 }
      )
      await pageA.getByRole("button", { name: /Иванов Иван.*Системный администратор/i }).click()
      const directResponse = await directReady
      const directBody = (await directResponse.json()) as { item?: { id?: string } }
      const channelId = directBody.item?.id
      expect(channelId).toBeTruthy()

      await expect(pageA.getByRole("heading", { name: /Иванов Иван/i })).toBeVisible({
        timeout: 10_000,
      })

      const dmSidebar = pageB.getByRole("button", { name: /Сидоров Иван/i })
      const sidebarVisible = await dmSidebar
        .waitFor({ state: "visible", timeout: 8_000 })
        .then(() => true)
        .catch(() => false)

      if (!sidebarVisible) {
        await pageB.goto(`/chat?channel=${channelId}`)
        await pageB.waitForURL(/\/chat\/?$/)
      }
      await dmSidebar.click()
      await expect(pageB.getByRole("heading", { name: /Сидоров Иван/i })).toBeVisible({
        timeout: 10_000,
      })

      const chatForm = pageA.locator("main form").filter({
        has: pageA.getByPlaceholder(/Напишите сообщение/),
      })
      const composerA = chatForm.getByPlaceholder(/Напишите сообщение/)
      await expect(composerA).toBeEnabled({ timeout: 10_000 })
      await composerA.click()
      await composerA.pressSequentially(msg, { delay: 15 })

      const postMessage = pageA.waitForResponse(
        (response) =>
          response.url().includes(`/api/chat/channels/${channelId}/messages`) &&
          response.request().method() === "POST" &&
          response.ok(),
        { timeout: 15_000 }
      )
      await expect(chatForm.getByRole("button", { name: "Отправить" })).toBeEnabled({
        timeout: 5_000,
      })
      await chatForm.getByRole("button", { name: "Отправить" }).click()
      await postMessage

      await expect(pageA.getByText(msg)).toBeVisible({ timeout: 5_000 })
      await expect(pageB.getByText(msg)).toBeVisible({ timeout: 15_000 })
    } finally {
      await contextA.close().catch(() => undefined)
      await contextB.close().catch(() => undefined)
    }
  })

  test("typing + edit доставляются без reload", async ({ browser }) => {
    test.setTimeout(90_000)
    const stamp = Date.now()
    const original = `E2E edit ${stamp}`
    const edited = `E2E edited ${stamp}`

    const contextA = await browser.newContext({ storageState: storageStateFor("employee") })
    const contextB = await browser.newContext()
    await loginViaApi(contextA, credentialsFor("employee"))
    await loginDemoContext(contextB)

    const pageA = await contextA.newPage()
    const pageB = await contextB.newPage()

    try {
      const sseReady = pageB.waitForResponse(
        (response) => response.url().includes("/api/chat/events") && response.ok(),
        { timeout: 20_000 }
      )
      await pageB.goto("/chat")
      await sseReady

      await pageA.goto("/chat")
      await pageA.locator("#employee-search").fill("Иванов")
      const directReady = pageA.waitForResponse(
        (response) => response.url().includes("/api/chat/direct") && response.ok(),
        { timeout: 20_000 }
      )
      await pageA.getByRole("button", { name: /Иванов Иван.*Системный администратор/i }).click()
      const directResponse = await directReady
      const directBody = (await directResponse.json()) as { item?: { id?: string } }
      const channelId = directBody.item?.id
      expect(channelId).toBeTruthy()

      await pageB.goto(`/chat?channel=${channelId}`)
      await pageB.waitForURL(/\/chat\/?$/)

      const chatForm = pageA.locator("main form").filter({
        has: pageA.getByPlaceholder(/Напишите сообщение/),
      })
      const composerA = chatForm.getByPlaceholder(/Напишите сообщение/)
      await composerA.click()

      const typingApi = pageA.waitForResponse(
        (response) =>
          response.url().includes(`/api/chat/channels/${channelId}/typing`) &&
          response.request().method() === "POST",
        { timeout: 10_000 }
      )
      await composerA.pressSequentially("печатаю…", { delay: 20 })
      await typingApi

      await expect(pageB.getByText(/печатает/i)).toBeVisible({ timeout: 8_000 })

      await composerA.fill(original)
      const postMessage = pageA.waitForResponse(
        (response) =>
          response.url().includes(`/api/chat/channels/${channelId}/messages`) &&
          response.request().method() === "POST" &&
          response.ok(),
        { timeout: 15_000 }
      )
      await chatForm.getByRole("button", { name: "Отправить" }).click()
      await postMessage
      await expect(pageB.getByText(original)).toBeVisible({ timeout: 15_000 })

      const bubble = pageA.getByText(original).first()
      await bubble.hover()
      await pageA.getByRole("button", { name: "Изменить" }).first().click()
      await pageA.locator("textarea").filter({ hasText: original }).fill(edited)
      const patchMessage = pageA.waitForResponse(
        (response) =>
          response.url().includes(`/api/chat/channels/${channelId}/messages/`) &&
          response.request().method() === "PATCH" &&
          response.ok(),
        { timeout: 15_000 }
      )
      await pageA.getByRole("button", { name: "Сохранить" }).click()
      await patchMessage

      await expect(pageA.getByText(edited)).toBeVisible({ timeout: 5_000 })
      await expect(pageB.getByText(edited)).toBeVisible({ timeout: 15_000 })
    } finally {
      await contextA.close().catch(() => undefined)
      await contextB.close().catch(() => undefined)
    }
  })
})

test.describe("Product journey — заявка в поддержку", () => {
  test.use({ storageState: storageStateFor("employee") })

  test.beforeEach(async ({ context }) => {
    await loginViaApi(context, credentialsFor("employee"))
  })

  test("POST /support → toast + строка в таблице", async ({ page }) => {
    const stamp = Date.now()
    const subject = `E2E заявка ${stamp}`

    await page.goto("/support")
    await expect(page.getByRole("heading", { name: "Поддержка" })).toBeVisible()

    await page.locator("#ticket-subject").fill(subject)
    await page.locator("#ticket-description").fill(`Описание E2E ${stamp}`)
    const createTicket = page.waitForResponse(
      (response) =>
        response.url().includes("/api/tickets") && response.request().method() === "POST"
    )
    await page.getByRole("button", { name: "Отправить заявку" }).click()
    await createTicket

    await expectToast(page, "Заявка отправлена")
    await expect(page.locator("tbody").getByText(subject)).toBeVisible({ timeout: 15_000 })
  })
})

test.describe("Product journey — отпуск", () => {
  test.use({ storageState: storageStateFor("employee") })

  test.beforeEach(async ({ context }) => {
    await loginViaApi(context, credentialsFor("employee"))
  })

  test("подача заявки → badge «На согласовании»", async ({ page }) => {
    const stamp = Date.now()
    const { start, end } = workingVacationRange(new Date(), 21 + (stamp % 14))

    await page.goto("/profile")
    await expect(page.getByRole("heading", { name: /Сидоров/i })).toBeVisible()
    const balanceReady = page.waitForResponse(
      (response) => response.url().includes("/api/vacations/balance") && response.ok(),
      { timeout: 20_000 }
    )
    await page.getByRole("button", { name: "Отпуск", exact: true }).click()
    await balanceReady
    await expect(page.getByText("Остаток дней")).toBeVisible({ timeout: 15_000 })

    await page.getByRole("button", { name: "Подать заявку" }).click()
    await expect(page.getByRole("heading", { name: "Подать заявку на отпуск" })).toBeVisible()

    await page.locator("#vacation-start").fill(start)
    await page.locator("#vacation-end").fill(end)
    await page.getByRole("button", { name: "Отправить заявку" }).click()

    await expectToast(page, "Заявка отправлена")
    await expect(page.getByText("На согласовании").first()).toBeVisible({ timeout: 10_000 })
  })
})
