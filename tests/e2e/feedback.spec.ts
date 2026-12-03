import { randomUUID } from "node:crypto"
import { expect, test, type APIRequestContext, type Browser } from "@playwright/test"
import sharp from "sharp"
import { feedbackStatusLabels } from "../../types/feedback"
import { credentialsFor, e2eBaseURL, loginViaApi, type TestAccount } from "./helpers/auth"

const api = "/api/feedback"
const adminApi = "/api/admin/feedback"
const formName = "Замечания и предложения"

async function signIn(browser: Browser, role: TestAccount) {
  const context = await browser.newContext({ baseURL: e2eBaseURL(), viewport: { width: 1280, height: 800 } })
  await loginViaApi(context, credentialsFor(role))
  return context
}

function feedbackPayload(description: string) {
  return { requestId: randomUUID(), kind: "idea", description, pagePath: "/dashboard" }
}

async function imageUpload(request: APIRequestContext, requestId: string, content: Buffer) {
  const signed = await request.post(`${api}/uploads/presign`, {
    data: { requestId, kind: "upload", contentType: "image/png", sizeBytes: content.length },
  })
  expect(signed.status()).toBe(200)
  const { item } = await signed.json()
  expect((await request.put(item.uploadUrl, { headers: { "Content-Type": "image/png" }, data: content })).ok()).toBe(true)
  return { id: item.id, kind: "upload" }
}

test.describe("Замечания и предложения", () => {
  test.skip(process.env.FEEDBACK_E2E !== "true", "Требуется изолированная тестовая БД")
  test.describe.configure({ timeout: 90_000 })

  test("сотрудник отправляет предложение, администратор отвечает, автор видит результат", async ({ browser, request }) => {
    expect((await request.get(api)).status()).toBe(401)
    const [author, admin, other] = await Promise.all([
      signIn(browser, "department_head"), signIn(browser, "admin"), signIn(browser, "second_department_head"),
    ])
    try {
      const page = await author.newPage()
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto("/dashboard?fixture=keep-out")
      await page.getByRole("button", { name: formName }).click()
      const dialog = page.getByRole("dialog", { name: formName })
      const bounds = (await dialog.boundingBox())!
      expect(bounds.x).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(375)
      const description = `Предложение E2E ${randomUUID()}`
      await dialog.getByLabel("Тип обращения").selectOption("idea")
      await dialog.getByLabel("Описание").fill(description)
      await dialog.getByRole("button", { name: "Отправить", exact: true }).click()
      await expect(dialog.getByRole("status")).toContainText(/Обращение № \d+ принято/)
      await dialog.getByRole("link", { name: "Открыть обращение" }).click()
      await expect(page.getByText(description, { exact: true })).toBeVisible()
      const id = new URL(page.url()).pathname.split("/").at(-1)
      const saved = (await (await admin.request.get(`${adminApi}/${id}`)).json()).item
      expect(saved.pagePath).toBe("/dashboard")
      expect((await other.request.get(`${api}/${id}`)).status()).toBe(404)
      expect((await other.request.get(`${adminApi}/${id}`)).status()).toBe(403)
      const forbiddenPage = await other.newPage()
      await forbiddenPage.goto(`/profile/feedback/${id}`)
      await expect(forbiddenPage.getByText("This page could not be found.")).toBeVisible()
      await expect(forbiddenPage.getByText(description, { exact: true })).toHaveCount(0)

      const review = await admin.newPage()
      await review.goto("/admin/feedback")
      await review.getByLabel("Тип обращения").selectOption("idea")
      await review.getByLabel("Статус", { exact: true }).selectOption("new")
      await review.getByRole("button", { name: "Применить" }).click()
      await review.getByRole("link").filter({ hasText: description }).click()
      await expect(review.getByRole("heading", { name: `Обращение № ${saved.number}` })).toBeVisible()
      await review.getByLabel("Статус", { exact: true }).selectOption("accepted")
      await expect(review.getByLabel("Статус", { exact: true })).toHaveValue("accepted")
      await review.getByLabel("Ответ автору").fill("Предложение принято в работу.")
      await review.getByRole("button", { name: "Сохранить", exact: true }).click()
      await expect(review.getByText("Ответ обновлён")).toBeVisible()
      const stale = await admin.request.patch(`${adminApi}/${id}`, {
        data: { version: saved.version, status: "done", reply: "Устаревший ответ" },
      })
      expect(stale.status()).toBe(409)
      await page.reload()
      const card = page.getByRole("main")
      await expect(card.getByText("Предложение принято в работу.")).toBeVisible()
      await expect(card.getByText("Принято", { exact: true })).toBeVisible()

      const input = feedbackPayload("Повтор отправки")
      const first = await author.request.post(api, { data: input })
      const repeat = await author.request.post(api, { data: input })
      expect(first.status()).toBe(201)
      expect(repeat.status()).toBe(200)
      expect(await repeat.json()).toEqual(await first.json())
    } finally {
      await Promise.all([author.close(), admin.close(), other.close()])
    }
  })

  test("главная администратора показывает пять последних активных обращений", async ({ browser }) => {
    const [author, admin] = await Promise.all([signIn(browser, "department_head"), signIn(browser, "admin")])
    try {
      const statuses = ["new", "accepted", "in_work", "new", "accepted", "new", "done", "wontfix", "duplicate"] as const
      const submitted: { id: string; number: number; description: string; statusLabel: string }[] = []
      for (const [index, status] of statuses.entries()) {
        const description = `Обращение для главной ${index + 1} ${randomUUID()}`
        const created = await author.request.post(api, { data: feedbackPayload(description) })
        expect(created.status()).toBe(201)
        const { item } = await created.json()
        if (status !== "new") {
          await expect(await admin.request.patch(`${adminApi}/${item.id}`, { data: { version: 1, status, reply: "" } })).toBeOK()
        }
        submitted.push({ ...item, description, statusLabel: feedbackStatusLabels[status] })
      }

      const latestActive = submitted.slice(1, 6).reverse()
      const review = await admin.newPage()
      await review.goto("/dashboard")
      const preview = review.getByRole("region", { name: formName, exact: true })
      const rows = preview.getByRole("list", { name: "Активные обращения" }).getByRole("listitem")
      await expect(rows).toHaveCount(5)
      for (const [index, item] of latestActive.entries()) {
        const row = rows.nth(index)
        await expect(row.getByRole("link")).toHaveAttribute("href", `/admin/feedback/${item.id}`)
        await expect(row.getByText(item.description, { exact: true })).toBeVisible()
        await expect(row.getByText(item.statusLabel, { exact: true })).toBeVisible()
      }

      const fullList = preview.getByRole("link", { name: "Все обращения" })
      for (const viewport of [{ width: 1920, height: 1080 }, { width: 1512, height: 859 }, { width: 375, height: 812 }]) {
        await review.setViewportSize(viewport)
        expect(await review.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0)
        expect(await preview.evaluate((section) => section.scrollWidth - section.clientWidth)).toBe(0)
        await fullList.scrollIntoViewIfNeeded()
        await expect(fullList).toBeInViewport({ ratio: 0.99 })
        await fullList.click({ trial: true })
      }

      await rows.first().getByRole("link").click()
      await expect(review.getByRole("heading", { name: `Обращение № ${latestActive[0].number}` })).toBeVisible()
      await review.goto("/dashboard")
      await fullList.click()
      await expect(review).toHaveURL(/\/admin\/feedback$/)
      await expect(review.getByRole("heading", { name: formName })).toBeVisible()

      const staff = await author.newPage()
      await staff.goto("/dashboard")
      await expect(staff.getByRole("heading", { name: "Главная" })).toBeVisible()
      await expect(staff.getByRole("region", { name: formName, exact: true })).toHaveCount(0)
      await expect(staff.getByText(latestActive[0].description, { exact: true })).toHaveCount(0)
    } finally {
      await Promise.all([author.close(), admin.close()])
    }
  })

  test("оба вложения сохраняются, снимок учитывает прокрутку, доступ имеют автор и администратор", async ({ browser }) => {
    test.skip(process.env.FEEDBACK_S3_E2E !== "true", "Требуется отдельный закрытый бакет MinIO")
    const [author, admin, other] = await Promise.all([
      signIn(browser, "department_head"), signIn(browser, "admin"), signIn(browser, "second_department_head"),
    ])
    const employee = await browser.newContext({ baseURL: e2eBaseURL() })
    try {
      await loginViaApi(employee, { email: "i.ivanov@snark.ru", password: process.env.DEMO_PASSWORD ?? "" })
      const page = await author.newPage()
      await page.goto("/profile/feedback")
      await page.locator("main").evaluate((main) => {
        const panel = document.createElement("div")
        panel.style.height = "1800px"
        panel.style.background = "linear-gradient(#111 0px 850px, #1bdb4f 850px 1800px)"
        main.append(panel)
        main.scrollTop = panel.offsetTop + 950
      })
      await page.getByRole("button", { name: formName }).click()
      const dialog = page.getByRole("dialog", { name: formName })
      await dialog.getByLabel("Описание").fill("Снимок и готовый файл")
      await dialog.getByRole("button", { name: "Сделать снимок экрана" }).click()
      const canvas = dialog.getByLabel("Снимок экрана с пометками")
      await expect(canvas).toBeVisible({ timeout: 25_000 })
      const pixel = await canvas.evaluate((node: HTMLCanvasElement) => {
        const ctx = node.getContext("2d")!
        return [...ctx.getImageData(node.width * 0.6, node.height * 0.5, 1, 1).data]
      })
      expect(pixel).toEqual([27, 219, 79, 255])
      await dialog.getByRole("button", { name: "Рамка" }).click()
      const box = (await canvas.boundingBox())!
      await page.mouse.move(box.x + 25, box.y + 25)
      await page.mouse.down()
      await page.mouse.move(box.x + 105, box.y + 80, { steps: 4 })
      await page.mouse.up()
      await expect(dialog.getByRole("button", { name: "Отменить пометку" })).toBeEnabled()
      const png = await sharp({
        create: { width: 32, height: 24, channels: 3, background: "#436abe" },
      }).png().toBuffer()
      await dialog.getByLabel("Файл с устройства").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png })
      await expect(dialog.getByAltText("Изображение с устройства")).toBeVisible()
      await dialog.getByRole("button", { name: "Отправить", exact: true }).click()
      await expect(dialog.getByRole("status")).toContainText("принято", { timeout: 30_000 })
      await dialog.getByRole("link", { name: "Открыть обращение" }).click()
      const files = page.getByRole("list", { name: "Вложения" }).getByRole("img")
      await expect(files).toHaveCount(2)
      const id = new URL(page.url()).pathname.split("/").at(-1)
      expect((await employee.request.get(`${api}/${id}`)).status()).toBe(404)
      for (const image of await files.all()) {
        const url = (await image.getAttribute("src"))!
        await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0)
        await expect(image).toBeVisible()
        const thumb = (await image.boundingBox())!
        expect(thumb.width).toBeLessThanOrEqual(256)
        expect((await author.request.get(url)).ok()).toBe(true)
        expect((await admin.request.get(url)).ok()).toBe(true)
        expect((await other.request.get(url)).status()).toBe(404)
        expect((await employee.request.get(url)).status()).toBe(404)
      }

      const screenshot = page.getByRole("button", { name: "Увеличить: Снимок экрана" })
      const viewer = page.getByRole("dialog", { name: "Снимок экрана" })
      await screenshot.click()
      const screenshotImage = viewer.getByRole("img", { name: "Снимок экрана", exact: true })
      await expect(screenshotImage).toBeVisible()
      await expect.poll(() => screenshotImage.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0)
      await expect.poll(async () => (await viewer.boundingBox())?.width).toBe(1280)
      const launcher = viewer.getByRole("button", { name: "Быстрые инструменты" })
      await launcher.click()
      await viewer.getByRole("dialog", { name: "Быстрые инструменты" }).getByRole("button", { name: formName }).click()
      await page.getByRole("dialog", { name: formName }).getByRole("button", { name: "Закрыть форму" }).click()
      await expect(launcher).toBeFocused()
      await expect(screenshotImage).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(viewer).toBeHidden()
      await expect(screenshot).toBeFocused()

      const review = await admin.newPage()
      await review.setViewportSize({ width: 375, height: 812 })
      await review.goto(`/admin/feedback/${id}`)
      const uploaded = review.getByRole("button", { name: "Увеличить: Файл с устройства" })
      await uploaded.click()
      const mobileViewer = review.getByRole("dialog", { name: "Файл с устройства" })
      await expect.poll(async () => (await mobileViewer.boundingBox())?.height).toBe(812)
      await expect.poll(() => mobileViewer.getByRole("img", { name: "Файл с устройства", exact: true })
        .evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0)
      await mobileViewer.getByRole("button", { name: "Закрыть просмотр" }).click()
      await expect(mobileViewer).toBeHidden()
    } finally {
      await Promise.all([author.close(), admin.close(), other.close(), employee.close()])
    }
  })

  test("просроченное или повреждённое вложение можно убрать и отправить текст", async ({ browser }) => {
    test.skip(process.env.FEEDBACK_S3_E2E !== "true", "Требуется отдельный закрытый бакет MinIO")
    const author = await signIn(browser, "department_head")
    try {
      const input = feedbackPayload("Проверка вложений")
      const oversize = await author.request.post(`${api}/uploads/presign`, {
        data: { requestId: input.requestId, kind: "upload", contentType: "image/png", sizeBytes: 8 * 1024 * 1024 + 1 },
      })
      expect(oversize.status()).toBe(400)
      const damagedFile = await imageUpload(author.request, input.requestId, Buffer.from("not an image"))
      const damaged = await author.request.post(api, { data: { ...input, files: [damagedFile] } })
      expect(damaged.status()).toBe(400)
      const missing = await author.request.post(api, { data: {
        ...input, files: [{ id: randomUUID(), kind: "upload" }],
      } })
      expect(missing.status()).toBe(400)
      expect((await author.request.post(api, { data: input })).status()).toBe(201)
    } finally {
      await author.close()
    }
  })
})
