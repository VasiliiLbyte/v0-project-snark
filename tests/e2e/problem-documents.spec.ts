import { expect, test, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { credentialsFor, loginViaApi } from "./helpers/auth"
import { documents, album } from "../../lib/contact-network/model"

test.skip(process.env.ALBUM_E2E !== "true", "Требуется изолированная база с тестовыми сотрудниками")
const access = "/api/admin/document-access"
const suffix = "/remarks/export"
for (const engine of ["chromium", "webkit"] as const)
  for (const width of [1920, 375]) {
    test(engine + " " + width + " · независимые документы П1", async ({ playwright, baseURL, request }) => {
      test.setTimeout(180000)
      const browser = await playwright[engine].launch({ executablePath: process.env["ALBUM_" + engine.toUpperCase()] })
      const context = () =>
        browser.newContext({
          baseURL,
          viewport: { width, height: width === 375 ? 812 : 1080 },
          hasTouch: width === 375,
        })
      const admin = await context(),
        author = await context(),
        reader = await context()
      const tag = randomUUID()
      const errors: string[] = []
      const originals = new Map<string, string[]>()
      async function capture(page: Page, name: string) {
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
      try {
        await loginViaApi(admin, credentialsFor("admin"))
        await loginViaApi(author, credentialsFor("department_head"))
        await loginViaApi(reader, credentialsFor("second_department_head"))
        const a = await admin.newPage(),
          p = await author.newPage(),
          r = await reader.newPage()
        for (const page of [a, p, r]) page.on("pageerror", (e) => errors.push(e.message))
        for (const doc of documents) {
          const endpoint = access + "?document=" + doc.id
          const { ids } = await (await admin.request.get(endpoint)).json()
          originals.set(endpoint, ids)
          expect((await admin.request.put(endpoint, { data: { previous: ids, ids: [] } })).ok()).toBe(true)
        }
        const people = await (await admin.request.get(access)).json()
        const albumReader = people.people.find((person: { name: string }) => person.name.includes("Сидоров")).id
        expect((await admin.request.put(access, { data: { previous: [], ids: [albumReader] } })).ok()).toBe(true)
        expect((await author.request.get(album.api + suffix)).status()).toBe(200)
        expect((await author.request.get("/api/documents/unknown")).status()).toBe(404)
        expect((await admin.request.get(access + "?document=unknown")).status()).toBe(404)
        await p.goto("/documents")
        await expect(p.getByRole("link", { name: /Открыть альбом/ })).toBeVisible()
        await capture(p, "catalog")
        await a.goto("/admin/document-access")
        for (const [id, code, count] of [
          ["galvanic", "Г-01", 22],
          ["loads", "Н-01", 22],
          ["assembly", "С-01", 19],
        ] as const) {
          const doc = documents.find((d) => d.id === id)!
          await p.getByRole("link", { name: new RegExp(doc.title) }).click()
          await expect(p.getByRole("heading", { name: doc.title, exact: true })).toBeVisible()
          await expect(p.locator("article[data-sheet-number]")).toHaveCount(count + 1)
          await capture(p, id + "-intro")
          const dialog = p.getByRole("dialog")
          async function send(kind: string, message: string) {
            await dialog.getByLabel("Вид замечания").selectOption(kind)
            await dialog.getByLabel("Текст замечания").fill(message)
            await dialog.getByText("Отправить замечание").click()
            await expect(dialog).toHaveCount(0)
          }
          await p.getByRole("button", { name: "Общее замечание", exact: true }).click()
          await send("Ошибка на странице", tag + " " + id + " общее")
          await p
            .locator('#p0 a[href="#' + code + '"]')
            .first()
            .click()
          const card = p.locator('[id="' + code + '"]')
          await expect(card).toBeInViewport()
          await p.getByRole("button", { name: "К обзору", exact: true }).click()
          await expect(p.locator("#p0")).toBeInViewport()
          await p.getByRole("button", { name: "Оглавление и поиск" }).click()
          await dialog.getByLabel("Поиск в документе").fill(code)
          await dialog.getByRole("button", { name: new RegExp("^" + code + " ") }).click()
          await expect(card).toBeInViewport()
          await p.getByRole("button", { name: "Увеличить листы" }).click()
          await p.getByRole("button", { name: "Сбросить масштаб листов, сейчас 125%" }).click()
          await expect(card).toBeInViewport()
          const img = card.locator("img").first()
          await img.evaluate((el: HTMLImageElement) => el.decode())
          const url = (await img.getAttribute("src"))!
          expect(url).toContain(doc.api + "/images/")
          expect((await request.get(url)).status()).toBe(401)
          await capture(p, id + "-card")
          await card.getByText("Оставить замечание", { exact: true }).click()
          await send("Не согласен", tag + " " + id + " карточка")
          await img.click()
          await dialog.getByText("Указать место").click()
          await send("Вопрос", tag + " " + id + " рисунок")
          await expect(card.getByText(tag + " " + id + " рисунок")).toBeVisible()
          expect((await request.get(doc.api + suffix)).status()).toBe(401)
          for (const user of [admin, reader, author])
            expect((await user.request.get(doc.api + suffix)).status()).toBe(403)
          expect(await (await reader.request.get(doc.api)).text()).not.toContain(tag)
          expect(
            (
              await author.request.post(doc.api, {
                data: {
                  documentId: album.id,
                  edition: "П1",
                  page: 2,
                  cardCode: code,
                  point: null,
                  message: "Подмена",
                  kind: "Вопрос",
                },
              })
            ).status(),
          ).toBe(400)
          await a.getByRole("combobox", { name: "Документ", exact: true }).selectOption(id)
          await expect(a.getByRole("heading", { name: doc.title })).toBeVisible()
          await a.getByRole("checkbox", { name: /Петрова/ }).click()
          await a.getByText("Сохранить права").click()
          await expect(a.getByText("Права сохранены")).toBeVisible()
          await capture(a, id + "-access")
          for (const other of documents.filter((d) => d.id !== id))
            expect((await reader.request.get(other.api + suffix)).status()).toBe(403)
          const response = await reader.request.get(doc.api + suffix)
          expect(response.status()).toBe(200)
          const file = await response.json()
          expect(file.album.id).toBe(id)
          const mine = file.remarks.filter((x: { message: string }) => x.message.includes(tag))
          expect(mine).toHaveLength(3)
          expect(mine[0]).toMatchObject({ page: 1, cardCode: code, figure: { number: 1 }, kind: "Вопрос" })
          await r.goto(mine[0].url)
          await expect(r.getByRole("button", { name: /Все замечания ·/ })).toBeVisible()
          await expect(r.getByRole("article", { name: code, exact: true })).toBeInViewport()
          await r.getByRole("button", { name: /Все замечания ·/ }).click()
          await r
            .getByRole("dialog")
            .getByText(tag + " " + id + " карточка")
            .click()
          await expect(r.locator('[id="' + code + '"] aside')).toBeInViewport()
          await capture(r, id + "-selected")
          await a.getByRole("checkbox", { name: /Петрова/ }).click()
          await a.getByText("Сохранить права").click()
          await expect(a.getByText("Права сохранены")).toBeVisible()
          expect((await reader.request.get(doc.api + suffix)).status()).toBe(403)
          await p.getByRole("main").getByRole("link", { name: "Документы", exact: true }).click()
          await expect(p.getByRole("link", { name: /Открыть альбом/ })).toBeVisible()
        }
        expect((await (await admin.request.get(access)).json()).ids).toEqual([albumReader])
        expect(await (await author.request.get(album.api + suffix)).text()).not.toContain(tag)
        expect(errors).toEqual([])
      } finally {
        try {
          for (const [endpoint, ids] of originals) {
            const previous = (await (await admin.request.get(endpoint)).json()).ids
            expect((await admin.request.put(endpoint, { data: { previous, ids } })).ok()).toBe(true)
          }
        } finally {
          await browser.close()
        }
      }
    })
  }
