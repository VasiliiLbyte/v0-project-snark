import { expect, test, type Page } from "@playwright/test"
import { checkReader, checkDrawing, checkSheetBoundary } from "./helpers/album-reader"
import { randomUUID } from "node:crypto"
import { credentialsFor, loginViaApi } from "./helpers/auth"
import { album } from "../../lib/contact-network/model"

const settings = "/api/admin/document-access"
async function layout(page: Page, name: string) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("main,[role=dialog]")].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    )
    .toBe(true)
  if (process.env.ALBUM_SCREENSHOTS)
    await page.screenshot({ path: process.env.ALBUM_SCREENSHOTS + "/" + name + ".png", animations: "disabled" })
}
for (const browserName of ["chromium", "webkit"] as const)
  test.describe(browserName, () => {
    test.skip(process.env.ALBUM_E2E !== "true", "Только отдельная БД с тестовыми сотрудниками")
    for (const width of [1920, 375])
      test("Альбом, метки и отзыв прав " + width, async ({ playwright, request, baseURL }) => {
        const browser = await playwright[browserName].launch({
          executablePath: process.env["ALBUM_" + browserName.toUpperCase()],
        })
        test.setTimeout(120000)
        const viewport = { width, height: width === 375 ? 812 : 1080 }
        const [admin, author, reader] = await Promise.all(
          ["admin", "department_head", "second_department_head"].map(() =>
            browser.newContext({ viewport, baseURL, hasTouch: width === 375 }),
          ),
        )
        const id = randomUUID(),
          shot = browserName + "-" + width
        const clear = async () => {
          const { ids } = await (await admin.request.get(settings)).json()
          return admin.request.put(settings, { data: { previous: ids, ids: [] } })
        }
        const errors: string[] = []
        try {
          await Promise.all([
            loginViaApi(admin, credentialsFor("admin")),
            loginViaApi(author, credentialsFor("department_head")),
            loginViaApi(reader, credentialsFor("second_department_head")),
          ])
          expect((await request.get(album.api)).status()).toBe(401)
          expect((await reader.request.put(settings, { data: { ids: [] } })).status()).toBe(403)
          expect((await clear()).ok()).toBe(true)
          const p = await author.newPage(),
            a = await admin.newPage(),
            r = await reader.newPage()
          for (const page of [p, a, r]) page.on("pageerror", (e) => errors.push(e.message))
          await p.goto("/documents")
          await layout(p, shot + "-documents")
          await p.getByRole("link", { name: /Открыть альбом/ }).click()
          await expect(p.locator("article[id^=sheet-]")).toHaveCount(162)
          await layout(p, shot + "-album")
          const send = async (text: string) => {
            await p.getByLabel("Текст замечания").fill(text)
            await p.getByRole("button", { name: "Отправить замечание" }).click()
            await expect(p.getByRole("dialog")).toHaveCount(0)
          }
          const direct = await author.newPage()
          await direct.goto(album.path + "#sheet-112")
          await expect(direct.getByRole("button", { name: /Мои замечания ·/ })).toBeVisible()
          await expect(direct.locator("#sheet-112")).toBeInViewport()
          await direct.close()
          await p.goto(album.path + "#sheet-112")
          await expect(p.locator("#sheet-112")).toBeInViewport()
          await checkSheetBoundary(p, shot, layout)
          await checkReader(p, shot, layout)
          await p.goto(album.path + "#sheet-2")
          await p.locator('#sheet-2 a[href="#sheet-10"]').click()
          await expect(p.locator("#sheet-10")).toBeInViewport()
          await p.getByRole("button", { name: "Общее замечание", exact: true }).click()
          await layout(p, shot + "-form")
          const endpoint = "**" + album.api
          await p.route(endpoint, async (route) => {
            if (route.request().method() !== "POST") return route.continue()
            await route.fulfill({ status: 503, json: { error: "Повторите попытку" } })
          })
          await p.getByLabel("Текст замечания").fill(id + " general")
          await p.getByRole("button", { name: "Отправить замечание" }).click()
          await expect(p.getByRole("dialog").getByRole("alert")).toHaveText("Повторите попытку")
          await p.unroute(endpoint)
          await expect(p.getByLabel("Текст замечания")).toHaveValue(id + " general")
          await send(id + " general")
          await p.getByRole("button", { name: "Оглавление и поиск" }).click()
          const search = p.getByLabel("Поиск в альбоме")
          await search.fill("ИК-55")
          await expect(
            p.getByRole("dialog").getByRole("button", { name: /12 10103 Изоляционная консоль ИК-55/ }),
          ).toBeVisible()
          await search.fill("10101")
          await p
            .getByRole("dialog")
            .getByRole("button", { name: /10 10101/ })
            .first()
            .click()
          const sheet = p.locator("#sheet-10")
          await expect(sheet).toBeInViewport()
          await sheet
            .locator("img")
            .first()
            .evaluate((img: HTMLImageElement) => img.decode())
          await layout(p, shot + "-sheet")
          await sheet.getByText("Оставить замечание").click()
          await send(id + " page")
          const img = sheet.locator("img").first()
          const url = await img.getAttribute("src")
          const anonymous = await request.get(url!)
          expect(anonymous.status()).toBe(401)
          expect(anonymous.headers()["cache-control"]).toBe("private, no-store")
          const png = await author.request.get(url!)
          expect(png.status()).toBe(200)
          expect(png.headers()["cache-control"]).toBe("private, max-age=31536000, immutable")
          const missing = await author.request.get(album.api + "/images/missing")
          expect(missing.status()).toBe(404)
          expect(missing.headers()["cache-control"]).toBe("private, no-store")
          expect((await author.request.get(album.api)).headers()["cache-control"]).toBe("private, no-store")
          await img.click()
          await p.getByText("Указать место", { exact: true }).click()
          const surface = p.getByRole("button", { name: "Положение метки" })
          const box = (await surface.boundingBox())!
          await surface.click({ position: { x: box.width * 0.3, y: box.height * 0.4 } })
          await layout(p, shot + "-point")
          await checkDrawing(p, shot, layout)
          await send(id + " private")
          await expect(sheet.getByText(id + " private", { exact: true })).toBeVisible()
          const own = await (await author.request.get(album.api)).json()
          const mark = own.items.find((x: { message: string }) => x.message === id + " private")
          expect(mark.point.x).toBeCloseTo(0.3, 1)
          expect(mark.point.y).toBeCloseTo(0.4, 1)
          expect((await author.request.post(album.api, { data: { ...mark, authorId: randomUUID() } })).status()).toBe(
            400,
          )
          for (const context of [reader, admin])
            expect(await (await context.request.get(album.api)).text()).not.toContain(id)
          await a.goto("/admin")
          await a.getByRole("link", { name: "Настроить права" }).click()
          await a.getByLabel("Поиск сотрудников").fill("Петрова")
          await a.getByRole("checkbox", { name: /Петрова/ }).click()
          await a.getByText("Сохранить права").click()
          await expect(a.getByText("Права сохранены")).toBeVisible()
          await layout(a, shot + "-access")
          expect((await admin.request.put(settings, { data: { previous: [], ids: [] } })).status()).toBe(409)
          await r.goto(album.path)
          await r.getByRole("button", { name: /Все замечания/ }).click()
          await r.getByLabel("Поиск замечаний").fill(id)
          const dialog = r.getByRole("dialog")
          await expect(dialog.getByText(id + " general")).toBeVisible()
          await expect(dialog.getByText(id + " page")).toBeVisible()
          await layout(r, shot + "-registry")
          await dialog.getByLabel("Страница", { exact: true }).selectOption("10")
          await expect(dialog.getByText(id + " general")).toHaveCount(0)
          await dialog.getByLabel("Вид замечания").selectOption("Ошибка")
          await dialog.getByLabel("Автор", { exact: true }).selectOption(mark.authorId)
          await dialog.getByText(id + " page").click()
          await expect(r.locator('#sheet-10 [data-block="nm"]')).toBeInViewport()
          await expect(r.locator("#sheet-10 aside").getByText(id + " page")).toBeInViewport()
          await r.getByRole("button", { name: /Все замечания/ }).click()
          await dialog.getByText(id + " private").click()
          await dialog.getByRole("button", { name: "Увеличить", exact: true }).click()
          const pin = dialog.locator('[data-pin="selected"]')
          await expect(pin).toBeVisible()
          const markBox = (await pin.boundingBox())!,
            drawing = (await dialog.locator("img").boundingBox())!
          expect((markBox.x + markBox.width / 2 - drawing.x) / drawing.width).toBeCloseTo(0.3, 1)
          expect((markBox.y + markBox.height / 2 - drawing.y) / drawing.height).toBeCloseTo(0.4, 1)
          await dialog.getByRole("button", { name: "Закрыть", exact: true }).click()
          await expect(r.locator("#sheet-10 aside").getByText(id + " private")).toBeInViewport()
          expect((await clear()).ok()).toBe(true)
          expect(await (await reader.request.get(album.api)).text()).not.toContain(id)
          await r.reload()
          await expect(r.getByRole("button", { name: /Мои замечания ·/ })).toBeVisible()
          await expect(r.getByText(id + " private")).toHaveCount(0)
          expect(errors).toEqual([])
        } finally {
          await clear()
          await browser.close()
        }
      })
  })
