import { randomUUID } from "node:crypto"
import { expect, test, type APIRequestContext, type APIResponse, type Browser } from "@playwright/test"
import { credentialsFor, e2eBaseURL, loginViaApi } from "./helpers/auth"
import type { DesignTaskBoard, DesignTaskDetail } from "../../types/design-tasks"

const api = "/api/design-tasks"
const workspace = "/workspace/design-tasks"
const settings = "/api/admin/design-tasks"

async function json<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status(), await response.text()).toBe(status)
  return response.json() as Promise<T>
}

async function useFixtures(browser: Browser) {
  const contexts = await Promise.all(Array.from({ length: 6 }, () => browser.newContext({ baseURL: e2eBaseURL() })))
  const [admin, author, anotherAuthor, designer, anotherDesigner, outsider] = contexts
  const authorCredentials = credentialsFor("department_head")
  const otherCredentials = credentialsFor("second_department_head")
  const engineerEmails = ["i.ivanov@snark.ru", "a.petrova@snark.ru", "a.novikov@snark.ru"]
  const demo = process.env.DEMO_PASSWORD ?? ""
  try {
    await Promise.all([
      loginViaApi(admin, credentialsFor("admin")), loginViaApi(author, authorCredentials), loginViaApi(anotherAuthor, otherCredentials),
      ...[designer, anotherDesigner, outsider].map((context, index) => loginViaApi(context, { email: engineerEmails[index], password: demo })),
    ])
    const { items: users } = await json<{ items: { email: string; id: string; firstName: string; lastName: string; departmentName: string | null }[] }>(await admin.request.get("/api/admin/users"))
    const authorIds = [authorCredentials.email, otherCredentials.email].map((email) => users.find((user) => user.email === email)!.id)
    const engineers = engineerEmails.map((email) => users.find((user) => user.email === email)!)
    const { items: departments } = await json<{ items: { id: string; name: string }[] }>(await admin.request.get("/api/admin/departments"))
    const departmentIds = [departments.find(({ name }) => name === engineers[0].departmentName)!.id]
    return {
      admin, author, anotherAuthor, designer, anotherDesigner, outsider, authorIds, departmentIds, engineers,
      configure: () => admin.request.put(settings, { data: { authorIds, departmentIds } }),
      close: async () => {
        try {
          await expect(await admin.request.put(settings, { data: { authorIds: [], departmentIds: [] } })).toBeOK()
        } finally {
          await Promise.all(contexts.map((context) => context.close()))
        }
      },
    }
  } catch (error) {
    await Promise.all(contexts.map((context) => context.close()))
    throw error
  }
}

async function stageFile(request: APIRequestContext, file: { name: string; bytes: Buffer }, scope: object) {
  const staged = await json<{ uploadId: string; url: string }>(await request.post(`${api}/uploads`, { data: { ...scope, size: file.bytes.length } }))
  const uploaded = await request.put(staged.url, { headers: { "Content-Type": "application/octet-stream" }, data: file.bytes })
  expect(uploaded.ok()).toBe(true)
  return { name: file.name, uploadId: staged.uploadId }
}

async function task(request: APIRequestContext, id: string) {
  return (await json<{ item: DesignTaskDetail }>(await request.get(`${api}/${id}`))).item
}

async function queue(request: APIRequestContext) {
  return json<DesignTaskBoard>(await request.get(api))
}

test.describe("Задачи конструкторам", () => {
  test.skip(process.env.DESIGN_TASKS_E2E !== "true", "Требуется отдельная база PostgreSQL с тестовыми сотрудниками")

  test("общий приоритет, защита карточек и файлов, доработка и приёмка автором", async ({ browser }) => {
    test.skip(process.env.DESIGN_TASKS_S3_E2E !== "true", "Требуется тестовый закрытый бакет S3")
    const fixture = await useFixtures(browser)
    const { author, anotherAuthor, designer, anotherDesigner, outsider, admin, engineers } = fixture
    try {
      await expect(await fixture.configure()).toBeOK()
      expect((await admin.request.get(api)).status()).toBe(403)
      expect((await outsider.request.get(api)).status()).toBe(403)

      const assigneeId = engineers[0].id
      const begin = { title: "Приоритет одна", assigneeId, description: "Подготовить рабочий чертёж", dueDate: "2030-12-15", requestId: randomUUID() }
      for (const override of [{ authorId: fixture.authorIds[1] }, { authorName: "Другой сотрудник" }]) {
        expect((await author.request.post(api, { data: { ...begin, ...override } })).status()).toBe(400)
      }
      const source = { name: "Исходная модель.step", bytes: Buffer.from("ISO-10303-21;") }
      const original = await stageFile(author.request, source, { requestId: begin.requestId })
      const create = { ...begin, files: [original] }
      const a = (await json<{ item: { id: string } }>(await author.request.post(api, { data: create }), 201)).item.id
      expect((await json<{ item: { id: string } }>(await author.request.post(api, { data: create }))).item.id).toBe(a)
      const b = (await json<{ item: { id: string } }>(await author.request.post(api, { data: { ...begin, title: "Приоритет две", requestId: randomUUID() } }), 201)).item.id
      const c = (await json<{ item: { id: string } }>(await anotherAuthor.request.post(api, { data: { ...begin, title: "Приоритет три", requestId: randomUUID() } }), 201)).item.id
      const originalTask = await task(author.request, c)
      expect(originalTask.authorId).toBe(fixture.authorIds[1])
      expect(originalTask.authorName).toBe(originalTask.events[0].actorName)
      expect((await task(anotherAuthor.request, a)).authorId).toBe(fixture.authorIds[0])
      const ids = async () => (await queue(designer.request)).items.filter(({ id }) => [a, b, c].includes(id)).map(({ id }) => id)
      expect(await ids()).toEqual([a, b, c])
      expect((await json<{ items: { entityId: string }[] }>(await designer.request.get("/api/notifications"))).items.some(({ entityId }) => entityId === a)).toBe(true)

      const fileId = (await task(anotherAuthor.request, a)).events[0].files[0].id
      const download = `${api}/${a}/files/${fileId}`
      expect((await anotherDesigner.request.get(`${api}/${a}`)).status()).toBe(404)
      expect((await anotherDesigner.request.get(download)).status()).toBe(404)
      const signed = await designer.request.get(download, { maxRedirects: 0 })
      expect(new URL(signed.headers().location).searchParams.get("response-content-disposition")).toContain("attachment")
      expect(await (await designer.request.get(download)).body()).toEqual(source.bytes)
      expect((await designer.request.post(`${api}/uploads`, { data: { requestId: randomUUID(), taskId: b, version: 1, size: 50 * 1024 * 1024 + 1 } })).status()).toBe(400)

      const step = (request: APIRequestContext, id: string, data: object) => request.patch(`${api}/${id}`, { data: { requestId: randomUUID(), ...data } })
      await expect(await step(designer.request, b, { action: "start", version: 1 })).toBeOK()
      expect((await step(designer.request, b, { action: "submit", version: 2 })).status()).toBe(400)
      await expect(await step(designer.request, b, { action: "submit", version: 2, text: "Чертёж подготовлен" })).toBeOK()
      expect(await ids()).toEqual([a, c])
      expect((await step(anotherAuthor.request, b, { action: "approve", version: 3 })).status()).toBe(403)

      const move = { assigneeId, id: c, beforeId: a, queueVersion: (await queue(anotherAuthor.request)).queueVersions[assigneeId] }
      const concurrent = await Promise.all([
        anotherAuthor.request.post(`${api}/move`, { data: move }), author.request.post(`${api}/move`, { data: move }),
      ])
      expect(concurrent.map((response) => response.status()).sort()).toEqual([200, 409])
      await expect(await step(author.request, b, { action: "return", version: 3, text: "Уточнить размеры" })).toBeOK()
      expect(await ids()).toEqual([c, b, a])

      const comment = { action: "comment", requestId: randomUUID(), text: "Размеры обновлены" }
      await expect(await designer.request.patch(`${api}/${b}`, { data: comment })).toBeOK()
      await expect(await designer.request.patch(`${api}/${b}`, { data: comment })).toBeOK()
      const submit = { requestId: randomUUID(), taskId: b, version: 4 }
      const result = await stageFile(designer.request, { name: "Результат.dwg", bytes: Buffer.from([3, 4, 5]) }, submit)
      await expect(await step(designer.request, b, { action: "submit", version: 4, requestId: submit.requestId, files: [result] })).toBeOK()
      await expect(await step(author.request, b, { action: "approve", version: 5 })).toBeOK()
      const completed = await task(designer.request, b)
      expect(completed.authorId).toBe(fixture.authorIds[0])
      expect(completed.status).toBe("completed")
      expect(completed.actions).toEqual([])
      expect(completed.events.map(({ kind }) => kind)).toEqual(["created", "start", "submit", "return", "comment", "submit", "approve"])
      expect(completed.events[5].files[0].name).toBe(result.name)
      expect((await json<DesignTaskBoard>(await designer.request.get(`${api}?view=completed`))).items.some(({ id }) => id === b)).toBe(true)

      await expect(await step(anotherAuthor.request, c, { action: "reassign", version: 1, assigneeId: engineers[1].id })).toBeOK()
      expect((await designer.request.get(`${api}/${c}`)).status()).toBe(404)
      const reassigned = await task(anotherDesigner.request, c)
      expect(reassigned).toMatchObject({
        authorId: originalTask.authorId, authorName: originalTask.authorName, assigneeId: engineers[1].id,
      })
      expect(reassigned.events.map(({ kind }) => kind)).toEqual(["created", "reassign"])
      await expect(await admin.request.put(settings, { data: { authorIds: fixture.authorIds, departmentIds: [] } })).toBeOK()
      expect((await designer.request.get(download)).status()).toBe(403)
      expect((await task(author.request, a)).authorId).toBe(fixture.authorIds[0])
    } finally {
      await fixture.close()
    }
  })

  test("доска, форма и карточка сохраняют вёрстку на десктопе и телефоне", async ({ browser }) => {
    test.setTimeout(60_000)
    const fixture = await useFixtures(browser)
    const { admin, author, engineers } = fixture
    try {
      const config = await admin.newPage()
      await config.setViewportSize({ width: 375, height: 812 })
      await config.goto("/admin/workspace-tools")
      const toolLink = config.getByRole("link", { name: "Задачи конструкторам", exact: true })
      await expect(toolLink).toBeVisible()
      await expect(config.getByRole("searchbox", { name: "Поиск постановщика" })).toHaveCount(0)
      await toolLink.press("Enter")
      await expect(config).toHaveURL(/\/admin\/workspace-tools\/design-tasks$/)
      await expect(config.getByRole("heading", { name: "Задачи конструкторам", level: 1 })).toBeVisible()
      await expect(config.getByRole("switch", { name: /Замечания цеха/ })).toHaveCount(0)
      const settingsForm = config.locator("form").filter({ has: config.getByRole("searchbox", { name: "Поиск постановщика" }) })
      const authorName = (await json<{ items: { id: string; lastName: string; firstName: string }[] }>(await admin.request.get("/api/admin/users"))).items.find(({ id }) => id === fixture.authorIds[0])!
      await settingsForm.getByRole("searchbox", { name: "Поиск постановщика" }).fill(authorName.lastName)
      await settingsForm.getByRole("checkbox", { name: new RegExp(`${authorName.lastName} ${authorName.firstName}`) }).click()
      await settingsForm.getByRole("checkbox", { name: engineers[0].departmentName!, exact: true }).click()
      const saveAccess = settingsForm.getByRole("button", { name: "Сохранить доступ" })
      const quickTools = config.getByRole("button", { name: "Быстрые инструменты" })
      await saveAccess.scrollIntoViewIfNeeded()
      await expect(quickTools).toBeInViewport()
      const [saveBounds, launcherBounds] = await Promise.all([saveAccess.boundingBox(), quickTools.boundingBox()])
      expect(saveBounds!.x).toBeGreaterThanOrEqual(launcherBounds!.x + launcherBounds!.width)
      await saveAccess.click()
      await expect(settingsForm.getByRole("status")).toHaveText("Доступ сохранён")
      await config.getByRole("link", { name: "Инструменты по ролям", exact: true }).click()
      await expect(config).toHaveURL(/\/admin\/workspace-tools$/)
      await expect(toolLink).toBeVisible()

      const page = await author.newPage()
      await page.goto("/workspace")
      await page.getByRole("link", { name: /Задачи конструкторам/ }).click()
      await expect(page).toHaveURL(new RegExp(`${workspace}$`))
      await expect(page.getByRole("heading", { name: "Задачи конструкторам", level: 1 })).toBeVisible()
      const person = (await queue(author.request)).people.find(({ id }) => id === engineers[0].id)!
      const name = `Проектирование приспособления ${randomUUID()}`
      const description = "Проверить размеры приспособления.\nПодготовить обновлённый чертёж для согласования."
      const secondName = `${name} · вторая задача`
      const { item: first } = await json<{ item: { id: string } }>(await author.request.post(api, { data: { requestId: randomUUID(), title: name, description, assigneeId: person.id } }), 201)
      await json(await author.request.post(api, { data: { requestId: randomUUID(), title: secondName, assigneeId: person.id } }), 201)

      await page.setViewportSize({ width: 1920, height: 1080 })
      await page.reload()
      const createdInForm = `Задача из формы ${randomUUID()}`
      await page.getByRole("button", { name: "Поставить задачу", exact: true }).click()
      const createForm = page.getByRole("dialog", { name: "Новая задача" })
      await createForm.getByLabel("Название задачи").fill(createdInForm)
      await expect(createForm).toContainText(`Постановщик — ${authorName.lastName} ${authorName.firstName}`)
      await createForm.getByLabel("Суть задачи").fill(description)
      await createForm.getByLabel("Желаемая дата готовности").fill("2030-12-15")
      await createForm.getByRole("combobox", { name: "Конструктор" }).click()
      await page.getByRole("option", { name: `${person.name} · ${person.department}`, exact: true }).click()
      if (process.env.DESIGN_TASKS_S3_E2E === "true") {
        await createForm.getByLabel("Исходные файлы").setInputFiles({ name: "Модель из формы.step", mimeType: "model/step", buffer: Buffer.from("CAD") })
      }
      await createForm.getByRole("button", { name: "Поставить задачу", exact: true }).click()
      const createdCard = page.getByRole("dialog", { name: createdInForm, exact: true })
      await expect(createdCard.getByText("15.12.2030", { exact: true })).toBeVisible()
      const brief = createdCard.getByRole("region", { name: "Суть задачи" })
      await expect(brief).toContainText(description)
      if (process.env.DESIGN_TASKS_S3_E2E === "true") {
        await expect(brief.getByRole("link", { name: "Модель из формы.step" })).toBeVisible()
        await createdCard.getByRole("link", { name: /К исходным файлам/ }).click()
        await expect(brief).toBeInViewport()
      }
      await createdCard.getByRole("button", { name: "Закрыть задачу" }).click()
      await expect(createdCard).toBeHidden()
      const lane = page.getByRole("region", { name: person.name, exact: true })
      const handle = lane.getByRole("button", { name: `Перетащить ${secondName}`, exact: true })
      await handle.click({ trial: true })
      const from = (await handle.boundingBox())!
      const to = (await lane.getByRole("button", { name: `Перетащить ${name}`, exact: true }).boundingBox())!
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
      await page.mouse.up()
      const orderedLinks = lane.getByRole("link").filter({ hasText: name })
      await expect(orderedLinks).toHaveText([secondName, name])

      for (const viewport of [{ width: 1920, height: 1080 }, { width: 1512, height: 859 }, { width: 375, height: 812 }]) {
        await page.setViewportSize(viewport)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
        if (viewport.width === 375) {
          await page.getByRole("combobox", { name: "Очередь конструктора" }).click()
          await page.getByRole("option", { name: person.name, exact: true }).click()
          await expect(lane.getByRole("button", { name: `Выше — ${name}`, exact: true })).toBeEnabled()
          await lane.getByRole("button", { name: `Выше — ${name}`, exact: true }).click()
          await expect(orderedLinks).toHaveText([name, secondName])
        }
        const card = lane.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) })
        await expect(card.locator("dt")).toHaveText(["Постановщик", "Исполнитель"])
        await expect(card.locator("dd").first()).toContainText(`${authorName.lastName} ${authorName.firstName}`)
        await expect(card.locator("dd").last()).toHaveText(person.name)
        await page.getByRole("button", { name: "Поставить задачу", exact: true }).click()
        const form = page.getByRole("dialog", { name: "Новая задача" })
        await form.getByLabel("Название задачи").fill(name)
        await form.getByRole("combobox", { name: "Конструктор" }).click()
        await page.getByRole("option", { name: `${person.name} · ${person.department}`, exact: true }).click()
        await form.getByLabel("Исходные файлы").setInputFiles({ name: `${"деталь".repeat(21)}.step`, mimeType: "application/octet-stream", buffer: Buffer.from("CAD") })
        await expect(form).toBeInViewport({ ratio: 0.99 })
        expect(await form.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
        await form.getByRole("button", { name: "Поставить задачу", exact: true }).click({ trial: true })
        await form.getByRole("button", { name: "Отмена", exact: true }).click()
        await page.goto(`${workspace}?task=${first.id}`)
        const panel = page.getByRole("dialog", { name, exact: true })
        await expect(panel).toBeInViewport({ ratio: 0.99 })
        const summary = panel.getByRole("region", { name: "Суть задачи" })
        await expect(summary).toContainText(description)
        await expect(summary).toBeInViewport()
        if (viewport.width === 375) {
          const tools = panel.getByRole("button", { name: "Быстрые инструменты" })
          const close = panel.getByRole("button", { name: "Закрыть задачу" })
          await expect(tools).toBeInViewport()
          const bounds = (await tools.boundingBox())!
          const closeBounds = (await close.boundingBox())!
          expect(bounds.y).toBeGreaterThanOrEqual(closeBounds.y + closeBounds.height)
          expect(bounds.y + bounds.height).toBeLessThan((await summary.boundingBox())!.y)
          await tools.click({ trial: true })
        }
        expect((await summary.boundingBox())!.y).toBeLessThan((await panel.locator("dl").boundingBox())!.y)
        expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
        await expect(panel.getByRole("button", { name: "Сменить исполнителя" })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
        await panel.getByRole("button", { name: "Закрыть задачу" }).click()
        await expect(page).toHaveURL(new RegExp(`${workspace}$`))
        await expect(panel).toBeHidden()
      }
      const designerPage = await fixture.designer.newPage()
      await designerPage.goto(`${workspace}?task=${first.id}`)
      const assignedCard = designerPage.getByRole("dialog", { name, exact: true })
      await expect(assignedCard.getByRole("region", { name: "Суть задачи" })).toContainText(description)
      await assignedCard.getByRole("button", { name: "Отправить на согласование", exact: true }).click()
      await assignedCard.getByLabel("Комментарий к результату").fill("Результат подготовлен в карточке")
      await assignedCard.getByRole("button", { name: "Отправить на согласование", exact: true }).click()
      await expect(assignedCard.getByText("На согласовании", { exact: true })).toBeVisible()
      const reviewPage = await author.newPage()
      await reviewPage.goto(`${workspace}?view=review&task=${first.id}`)
      const review = reviewPage.getByRole("dialog", { name, exact: true })
      await review.getByRole("button", { name: "Принять результат", exact: true }).click()
      await expect(review.getByText("Выполнена", { exact: true })).toBeVisible()
    } finally {
      await fixture.close()
    }
  })
})
