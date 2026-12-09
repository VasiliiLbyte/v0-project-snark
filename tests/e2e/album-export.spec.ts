import { expect, test } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { album } from "../../lib/contact-network/model"
import { credentialsFor, loginViaApi } from "./helpers/auth"

const endpoint = album.api + "/remarks/export"
const settings = "/api/admin/document-access"
const downloadName = "Скачать все замечания (JSON)"
test.skip(process.env.ALBUM_E2E !== "true", "Требуется изолированная база с тестовыми пользователями")
for (const engine of ["chromium", "webkit"] as const) {
  for (const [width, height] of [
    [1920, 1080],
    [1512, 859],
    [375, 812],
  ]) {
    test(
      engine + " " + width + " · выбор листа, возврат к записи и полный JSON",
      async ({ playwright, baseURL, request }, testInfo) => {
        test.setTimeout(120000)
        const browser = await playwright[engine].launch({
          executablePath: process.env["ALBUM_" + engine.toUpperCase()],
        })
        const context = () => browser.newContext({ baseURL, viewport: { width, height }, hasTouch: width === 375 })
        const admin = await context(),
          author = await context(),
          reader = await context()
        const tag = randomUUID()
        const access = async (ids: string[]) => {
          const state = await (await admin.request.get(settings)).json()
          expect((await admin.request.put(settings, { data: { previous: state.ids, ids } })).ok()).toBe(true)
        }
        try {
          await loginViaApi(admin, credentialsFor("admin"))
          await loginViaApi(author, credentialsFor("department_head"))
          await loginViaApi(reader, credentialsFor("second_department_head"))
          await access([])
          expect((await request.get(endpoint)).status()).toBe(401)
          for (const user of [admin, author, reader]) expect((await user.request.get(endpoint)).status()).toBe(403)
          async function add(page: number | null, message: string, point: object | null = null) {
            const result = await author.request.post(album.api, {
              data: { edition: album.edition, page, point, kind: "Предложение", message },
            })
            expect(result.status()).toBe(201)
            return (await result.json()).id as string
          }
          const general = await add(null, tag + " Общее")
          const marked = await add(112, tag + " Рисунок", { figure: 1, x: 0, y: 1 })
          const chosenText = tag + " Проверить исполнение\n" + "Подробное описание замечания. ".repeat(24).trim()
          const secondMark = await add(112, tag + " Другая метка", { figure: 1, x: 0.45, y: 0.6 })
          const chosen = await add(32, chosenText)
          for (let i = 0; i < 8; i++) await add(32, tag + " Вопрос " + i)
          const own = await author.newPage()
          await own.goto(album.path)
          await own.getByRole("button", { name: /Мои замечания ·/ }).click()
          const personal = own.getByRole("dialog")
          await personal.getByLabel("Поиск замечаний").fill(tag + " Общее")
          await expect(personal.getByRole("button", { name: downloadName })).toHaveCount(0)
          await personal.locator('[data-remark-id="' + general + '"]').click()
          await expect(own.locator("#sheet-0 details[open] [aria-label='Выбранное замечание']")).toBeInViewport()
          const people = await (await admin.request.get(settings)).json()
          const reviewer = people.people.find((p: { name: string }) => p.name.includes("Петрова"))
          await access([reviewer.id])
          const page = await reader.newPage()
          const dialog = page.getByRole("dialog")
          const getFile = dialog.getByRole("button", { name: downloadName })
          const search = dialog.getByLabel("Поиск замечаний")
          const row = dialog.locator('[data-remark-id="' + chosen + '"]')
          const sheet = page.locator("#sheet-32")
          const note = sheet.getByRole("complementary", { name: "Выбранное замечание" })
          async function checkLayout(name: string) {
            await expect
              .poll(() =>
                page.evaluate(() =>
                  [...document.querySelectorAll("main,[role=dialog]")].every((e) => e.scrollWidth <= e.clientWidth + 1),
                ),
              )
              .toBe(true)
            if (process.env.ALBUM_SCREENSHOTS)
              await page.screenshot({
                path: process.env.ALBUM_SCREENSHOTS + "/" + engine + "-" + width + "-" + name + ".png",
                animations: "disabled",
              })
          }
          await page.goto(album.path + "#sheet-58")
          if (width === 1920) await page.getByRole("button", { name: "Увеличить листы" }).click()
          await page.getByRole("button", { name: /Все замечания ·/ }).click()
          await search.fill(tag)
          await dialog.getByLabel("Страница", { exact: true }).selectOption("32")
          await dialog.getByLabel("Вид замечания").selectOption("Предложение")
          const ownReview = await (await author.request.get(album.api)).json()
          const authorId = ownReview.items.find((item: { id: string }) => item.id === chosen).authorId
          await dialog.getByLabel("Автор", { exact: true }).selectOption(authorId)
          await expect(row).toBeVisible()
          await checkLayout("export")
          const pending = page.waitForEvent("download")
          await getFile.click()
          const downloaded = await pending
          expect(downloaded.suggestedFilename()).toMatch(/^contact-network-m3-remarks-\d{4}-\d{2}-\d{2}\.json$/)
          const path = testInfo.outputPath("remarks.json")
          await downloaded.saveAs(path)
          const file = JSON.parse(await readFile(path, "utf8"))
          const all = await (await reader.request.get(album.api)).json()
          expect(file.count).toBe(all.items.length)
          expect(file.remarks.map((r: { id: string }) => r.id)).toEqual(all.items.map((r: { id: string }) => r.id))
          expect(file.remarks).toContainEqual(expect.objectContaining({ id: general, scope: "album" }))
          expect(file.remarks).toContainEqual(
            expect.objectContaining({
              id: chosen,
              page: 32,
              message: chosenText,
              url: baseURL + album.path + "#sheet-32",
            }),
          )
          expect(file.remarks).toContainEqual(
            expect.objectContaining({ id: marked, figure: expect.objectContaining({ number: 2, x: 0, y: 1 }) }),
          )
          const response = await reader.request.get(endpoint)
          expect(response.status()).toBe(200)
          expect(response.headers()["cache-control"]).toBe("private, no-store")
          expect(response.headers()["content-disposition"]).toContain("attachment")
          await row.scrollIntoViewIfNeeded()
          const offset = () => dialog.evaluate((el) => el.scrollTop)
          const before = await offset()
          expect(before).toBeGreaterThan(0)
          await row.click()
          await expect(sheet.locator('[data-block="nm"]')).toBeInViewport()
          await expect(note).toBeInViewport()
          const titleBox = await sheet.locator('[data-block="nm"]').boundingBox()
          const toolbarButton = await page.getByRole("button", { name: /Все замечания ·/ }).boundingBox()
          expect(titleBox!.y).toBeGreaterThan(toolbarButton!.y + toolbarButton!.height)
          await expect(note).toContainText("Проверить исполнение")
          await expect(sheet.locator("footer [aria-current=true]")).toHaveAttribute("id", "remark-" + chosen)
          await checkLayout("selected")
          await note.getByText("Показать полностью").click()
          await note.getByText("Свернуть").click()
          await note.getByText("К списку замечаний").click()
          await expect(search).toHaveValue(tag)
          await expect(dialog.getByLabel("Страница", { exact: true })).toHaveValue("32")
          await expect(dialog.getByLabel("Автор", { exact: true })).toHaveValue(authorId)
          await expect(row).toBeInViewport()
          await expect.poll(async () => Math.abs((await offset()) - before)).toBeLessThanOrEqual(2)
          await dialog.getByText(tag + " Вопрос 3", { exact: true }).click()
          await expect(note).toContainText("Вопрос 3")
          await note.getByLabel("Снять выделение").click()
          await expect(note).toHaveCount(0)
          await page.getByRole("button", { name: /Все замечания ·/ }).click()
          await search.fill(tag + " Рисунок")
          await dialog.locator('[data-remark-id="' + marked + '"]').click()
          await dialog.locator('[data-remark-id="' + secondMark + '"]').click()
          await dialog.getByRole("button", { name: "Закрыть", exact: true }).click()
          const selected = page.locator("#sheet-112 aside")
          await expect(selected).toBeInViewport()
          await expect(selected).toContainText("Другая метка")
          await selected.getByText("К списку замечаний").click()
          await expect(getFile).toBeVisible()
          await access([])
          expect((await reader.request.get(endpoint)).status()).toBe(403)
          await getFile.click()
          await expect(getFile).toHaveCount(0)
          await expect(dialog).not.toContainText(tag)
        } finally {
          try {
            await access([])
          } finally {
            await browser.close()
          }
        }
      },
    )
  }
}
