import sharp from "sharp"
import { randomUUID } from "node:crypto"
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test"
import { shopRemarkToday } from "../../lib/shop-remarks/policy"
import { adminPortalUserCreatedResponseSchema } from "../../lib/validators/portal"
import type { WorkspaceToolRoleSetting } from "../../lib/workspace/tools"
import type { AdminDepartmentsResponse, AdminPortalUsersResponse } from "../../types/portal"
import { SHOP_REMARK_CATEGORY_LABEL, type ShopRemarkTechnologist } from "../../types/shop-remarks"
import { credentialsFor, e2eBaseURL, loginViaApi } from "./helpers/auth"

const path = "/api/shop-remarks"
const workspace = "/workspace"
const register = `${workspace}/shop-remarks`
const enabled = process.env.SHOP_REMARKS_E2E === "true"

function date(daysFromToday = 0) {
  return shopRemarkToday(new Date(Date.now() + daysFromToday * 86400000))
}

function testConfig() {
  return JSON.parse(process.env.SHOP_REMARKS_PILOT_CONFIG ?? "{}") as { departmentId: string; technologistIds: [string, string] }
}

async function signIn(browser: Browser, role: "master" | "coordinator" | "technologist" | "alternate" | "admin" | "employee") {
  const context = await browser.newContext({ baseURL: e2eBaseURL(), locale: "ru-RU", viewport: { width: 1920, height: 1080 } })
  switch (role) {
    case "master": await loginViaApi(context, credentialsFor("department_head")); break
    case "coordinator": await loginViaApi(context, credentialsFor("second_department_head")); break
    case "admin": await loginViaApi(context, credentialsFor("admin")); break
    default: await loginViaApi(context, {
      email: { technologist: "i.ivanov@snark.ru", alternate: "a.petrova@snark.ru", employee: "m.sidorov@snark.ru" }[role],
      password: process.env.DEMO_PASSWORD ?? "",
    })
  }
  return context
}

async function openNotice(page: Page, title: string) {
  await page.getByRole("button", { name: "Уведомления", exact: true }).click()
  await page.getByRole("link", { name: new RegExp(title) }).click()
}

async function openWorkspaceTool(page: Page, duty: string) {
  await page.goto(workspace)
  await expect(page.getByRole("link", { name: "Цифровое рабочее пространство", exact: true })).toBeVisible()
  const tool = page.getByRole("link", { name: /^Замечания цеха/ })
  await expect(tool).toContainText(duty)
  await tool.click()
  await expect(page).toHaveURL(new RegExp(`${register}$`))
}

function createPayload(description: string) {
  return {
    requestId: randomUUID(), article: `Корпус ${randomUUID()}`, reporter: "Иванов Иван Иванович",
    category: "printing", description,
  }
}

async function detail(api: APIRequestContext, id: string) {
  const response = await api.get(`${path}/${id}`)
  expect(response.status()).toBe(200)
  return (await response.json()).item
}

test.describe("Замечания цеха · пилот", () => {
  test.skip(!enabled, "Укажите конфигурацию и тестовые учётные записи пилота")
  test.describe.configure({ timeout: 90_000 })

  test("доступ по подразделениям и для всех руководителей сохраняется и даёт полный доступ к замечаниям", async ({ browser }) => {
    const [admin, master, colleague, unassigned] = await Promise.all([
      signIn(browser, "admin"), signIn(browser, "master"), signIn(browser, "employee"),
      browser.newContext({ baseURL: e2eBaseURL() }),
    ])
    const settingsPath = "/api/admin/workspace-tools"
    const setting = { toolId: "shop-remarks", role: "department_head", enabled: true, departmentScope: "pilot", departmentIds: [] }
    const { settings } = await (await admin.request.get(settingsPath)).json() as { settings: WorkspaceToolRoleSetting[] }
    const previous = settings.find(({ toolId, role }) => toolId === setting.toolId && role === setting.role)
    let unassignedId: string | undefined
    try {
      expect((await master.request.get(settingsPath)).status()).toBe(403)
      expect((await master.request.put(settingsPath, { data: setting })).status()).toBe(403)
      expect((await admin.request.put(settingsPath, { data: { ...setting, role: "admin", enabled: false } })).status()).toBe(400)
      expect((await admin.request.put(settingsPath, { data: setting })).status()).toBe(200)
      expect((await master.request.get(path)).status()).toBe(200)
      expect((await admin.request.get(path)).status()).toBe(200)
      expect((await colleague.request.get(path)).status()).toBe(403)

      const { items: colleagues } = await (await admin.request.get("/api/admin/users")).json() as AdminPortalUsersResponse
      const { items: departments } = await (await admin.request.get("/api/admin/departments")).json() as AdminDepartmentsResponse
      const person = colleagues.find(({ email }) => email === "m.sidorov@snark.ru")!
      const department = departments.find(({ name }) => name === person.departmentName)!
      expect(department.id).not.toBe(testConfig().departmentId)
      const masterAccount = colleagues.find(({ email }) => email === credentialsFor("department_head").email)
      expect(masterAccount?.departmentName).not.toBe(department.name)
      for (const departmentIds of [[], [randomUUID()]]) {
        expect((await admin.request.put(settingsPath, { data: { ...setting, departmentScope: "selected", departmentIds } })).status()).toBe(400)
      }

      const email = `workspace-qa-${randomUUID()}@snark.ru`
      const createdUser = await admin.request.post("/api/admin/users", {
        data: { email, firstName: "Тест", lastName: "Руководитель", middleName: "Тестович", role: "department_head" },
      })
      expect(createdUser.status()).toBe(201)
      const { item: user, credentials } = adminPortalUserCreatedResponseSchema.parse(await createdUser.json())
      unassignedId = user.id
      expect(user.departmentName).toBeNull()
      const login = await unassigned.request.post("/api/auth/login", { data: { email, password: credentials.temporaryPassword } })
      expect(login.ok()).toBe(true)
      const password = randomUUID()
      expect((await unassigned.request.post("/api/auth/change-password", { data: { password, confirmation: password } })).status()).toBe(200)
      expect((await unassigned.request.get(path)).status()).toBe(403)

      const administration = await admin.newPage()
      await administration.goto("/admin")
      await administration.getByRole("link", { name: "Настроить доступ" }).click()
      await expect(administration.getByRole("heading", { name: "Инструменты по ролям" })).toBeVisible()
      await expect(administration.getByRole("link", { name: "Задачи конструкторам", exact: true })).toBeVisible()
      await expect(administration.getByRole("switch", { name: /Замечания цеха/ })).toHaveCount(0)
      await administration.getByRole("link", { name: "Замечания цеха", exact: true }).click()
      await expect(administration).toHaveURL(/\/admin\/workspace-tools\/shop-remarks$/)
      await expect(administration.getByRole("heading", { name: "Замечания цеха", level: 1 })).toBeVisible()
      await expect(administration.getByRole("searchbox", { name: "Поиск постановщика" })).toHaveCount(0)
      await expect(administration.getByText("Всегда доступен", { exact: true })).toBeVisible()

      const toggle = administration.getByRole("switch", { name: /Замечания цеха.*Руководитель отдела/ })
      const selected = administration.getByRole("radio", { name: "Выбранные подразделения" })
      const all = administration.getByRole("radio", { name: "Все подразделения" })
      const save = async () => {
        await administration.getByRole("button", { name: "Сохранить", exact: true }).click()
        await expect(administration.getByRole("status").filter({ hasText: "Доступ сохранён" })).toBeVisible()
      }
      await expect(toggle).toBeChecked()
      await selected.click()
      const departmentChoice = administration.getByRole("checkbox", {
        name: department.parentName ? `${department.name} · ${department.parentName}` : department.name, exact: true,
      })
      await departmentChoice.click()
      await save()
      await administration.reload()
      await expect(selected).toBeChecked()
      await expect(departmentChoice).toBeChecked()
      expect((await master.request.get(path)).status()).toBe(403)
      await administration.setViewportSize({ width: 375, height: 812 })
      expect(await administration.evaluate(() => document.documentElement.scrollWidth)).toBe(375)

      const colleaguePage = await colleague.newPage()
      await openWorkspaceTool(colleaguePage, "Отработка замечаний")
      await expect(colleaguePage.getByRole("button", { name: "Зарегистрировать замечание", exact: true })).toBeVisible()
      const created = await colleague.request.post(path, { data: createPayload("Проверка доступа из другого отдела") })
      expect(created.status()).toBe(201)
      const { id } = (await created.json()).item
      const { technologists } = await (await colleague.request.get(path)).json()
      expect(technologists.map(({ id: userId }: { id: string }) => userId)).toContain(person.id)
      expect((await admin.request.patch(`${path}/${id}`, {
        data: { action: "assign", version: 1, assigneeId: unassignedId, plannedDate: date() },
      })).status()).toBe(400)
      expect((await admin.request.patch(`${path}/${id}`, {
        data: { action: "assign", version: 1, assigneeId: person.id, assigneeDepartmentId: testConfig().departmentId, plannedDate: date() },
      })).status()).toBe(400)
      expect(await detail(admin.request, id)).toMatchObject({ version: 1, assigneeDepartmentName: null })
      for (const data of [
        { action: "assign", version: 1, assigneeId: person.id, assigneeDepartmentId: department.id, plannedDate: date() },
        { action: "start", version: 2 },
        { action: "resolve", version: 3, actualDate: date(), resolution: "Замечание устранено" },
        { action: "handoff", version: 4, handoffDate: date(), noticeNumber: "QA-1" },
      ]) {
        expect((await colleague.request.patch(`${path}/${id}`, { data })).status()).toBe(200)
      }
      expect(await detail(admin.request, id)).toMatchObject({
        status: "resolved", noticeNumber: "QA-1", assigneeDepartmentId: department.id, assigneeDepartmentName: department.name,
      })
      expect((await unassigned.request.get(`${path}/${id}`)).status()).toBe(403)

      await toggle.click()
      await save()
      await administration.reload()
      await expect(toggle).not.toBeChecked()
      await expect(departmentChoice).toBeChecked()

      expect((await master.request.get(path)).status()).toBe(403)
      expect((await colleague.request.get(`${path}/${id}`)).status()).toBe(403)
      expect(await (await master.request.get(`${path}/access`)).json()).toEqual({ enabled: false })
      const masterPage = await master.newPage()
      await masterPage.goto(workspace)
      await expect(masterPage.getByRole("heading", { name: "Инструменты пока не назначены" })).toBeVisible()
      await masterPage.goto(register)
      await expect(masterPage.getByRole("heading", { name: "Недостаточно прав доступа" })).toBeVisible()

      const adminPage = await admin.newPage()
      await openWorkspaceTool(adminPage, "Назначение исполнителей")
      expect((await admin.request.get(path)).status()).toBe(200)

      await toggle.click()
      await all.click()
      await save()
      await administration.reload()
      await expect(toggle).toBeChecked()
      await expect(all).toBeChecked()
      expect((await master.request.get(path)).status()).toBe(200)
      await masterPage.goto(workspace)
      await expect(masterPage.getByRole("link", { name: /^Замечания цеха/ })).toBeVisible()
      const unassignedPage = await unassigned.newPage()
      await unassignedPage.goto("/dashboard")
      await expect(unassignedPage.getByRole("link", { name: /^Замечания цеха/ })).toBeVisible()
      await openWorkspaceTool(unassignedPage, "Назначение исполнителей")
      await expect(unassignedPage.getByRole("button", { name: "Зарегистрировать замечание", exact: true })).toBeVisible()
      expect(await detail(unassigned.request, id)).toMatchObject({ status: "resolved" })
      const withoutDepartment = await unassigned.request.post(path, { data: createPayload("Назначение без подразделения") })
      expect(withoutDepartment.status()).toBe(201)
      const { id: anotherId } = (await withoutDepartment.json()).item
      expect((await admin.request.patch(`${path}/${anotherId}`, {
        data: { action: "assign", version: 1, assigneeId: unassignedId, assigneeDepartmentId: null, plannedDate: date() },
      })).status()).toBe(200)
      expect(await detail(unassigned.request, anotherId)).toMatchObject({ assigneeDepartmentId: null, assigneeDepartmentName: "Без подразделения" })
    } finally {
      await admin.request.put(settingsPath, { data: previous ?? setting })
      if (unassignedId) await admin.request.delete(`/api/admin/users/${unassignedId}`)
      await Promise.all([admin.close(), master.close(), colleague.close(), unassigned.close()])
    }
  })

  test("форма регистрации сохраняет выравнивание и доступность кнопок на разных экранах", async ({ browser }) => {
    const master = await signIn(browser, "master")
    try {
      const page = await master.newPage()
      for (const viewport of [{ width: 1920, height: 1080 }, { width: 1512, height: 859 }, { width: 375, height: 812 }]) {
        await page.setViewportSize(viewport)
        await page.goto(register)
        await page.getByRole("button", { name: "Зарегистрировать замечание", exact: true }).click()
        const dialog = page.getByRole("dialog", { name: "Новое замечание", exact: true })
        const date = dialog.getByLabel("Дата поступления", { exact: true })
        const time = dialog.getByLabel("Время поступления (МСК)", { exact: true })
        const category = dialog.getByRole("combobox", { name: "Тип замечания" })
        const reporter = dialog.getByLabel("Кто сообщил", { exact: true })

        await expect(dialog).toBeInViewport({ ratio: 0.99 })
        await expect(dialog.getByText(/Фиксируется при регистрации|Укажите ФИО человека/)).toHaveCount(0)
        await expect(date).not.toBeEditable()
        await category.click()
        await page.getByRole("option", { name: SHOP_REMARK_CATEGORY_LABEL.engineering_documents_update, exact: true }).click()
        expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)

        const mobile = viewport.width === 375
        for (const [first, second] of [[date, time], [category, reporter]]) {
          const firstBounds = (await first.boundingBox())!
          const secondBounds = (await second.boundingBox())!
          if (mobile) {
            expect(secondBounds.x).toBeCloseTo(firstBounds.x, 0)
            expect(secondBounds.y).toBeGreaterThanOrEqual(firstBounds.y + firstBounds.height)
          } else {
            expect(secondBounds.y).toBeCloseTo(firstBounds.y, 0)
            expect(secondBounds.x).toBeGreaterThanOrEqual(firstBounds.x + firstBounds.width)
          }
        }

        const submit = dialog.getByRole("button", { name: "Зарегистрировать", exact: true })
        const cancel = dialog.getByRole("button", { name: "Отмена", exact: true })
        if (mobile) await submit.scrollIntoViewIfNeeded()
        await expect(submit).toBeInViewport({ ratio: 0.99 })
        await expect(cancel).toBeInViewport({ ratio: 0.99 })
        await submit.click({ trial: true })
        await cancel.click()
        await expect(dialog).toBeHidden()
      }
    } finally {
      await master.close()
    }
  })

  test("мастер, координатор и исполнитель проводят замечание из ЦРП до результата", async ({ browser }) => {
    const [master, coordinator, technologist, admin] = await Promise.all([
      signIn(browser, "master"), signIn(browser, "coordinator"), signIn(browser, "technologist"), signIn(browser, "admin"),
    ])
    try {
      const input = createPayload("Не печатается ярлык изделия")
      const masterPage = await master.newPage()
      await openWorkspaceTool(masterPage, "Регистрация замечаний")
      await masterPage.getByRole("button", { name: "Зарегистрировать замечание", exact: true }).click()
      const createForm = masterPage.getByRole("dialog", { name: "Новое замечание" })
      await createForm.getByLabel("Артикул или объект").fill(input.article)
      await expect(createForm.getByLabel("Запуск", { exact: true })).toHaveCount(0)
      await expect(createForm.getByLabel("Кто сообщил")).toHaveAttribute("placeholder", "ФИО")
      await expect(createForm.getByLabel("Кто сообщил")).toHaveAccessibleDescription(/ФИО человека, который сообщил/)
      const receiptDate = createForm.getByLabel("Дата поступления", { exact: true })
      await expect(receiptDate).toHaveValue(date().split("-").reverse().join("."))
      await expect(receiptDate).not.toBeEditable()
      const receiptTime = createForm.getByLabel("Время поступления (МСК)", { exact: true })
      await expect(receiptTime).toHaveValue(/^([01]\d|2[0-3]):[0-5]\d$/)
      await receiptTime.fill("00:00")
      await createForm.getByRole("combobox", { name: "Тип замечания" }).click()
      await masterPage.getByRole("option", { name: "Печать заданий" }).click()
      await createForm.getByLabel("Кто сообщил").fill(input.reporter)
      await createForm.getByLabel("Описание замечания").fill(input.description)
      await createForm.getByRole("button", { name: "Зарегистрировать", exact: true }).click()
      await expect(masterPage.getByRole("dialog", { name: /^Замечание №/ })).toBeVisible()
      const id = new URL(masterPage.url()).searchParams.get("remark")!
      const saved = await detail(master.request, id)
      expect(saved).toMatchObject({ receivedDate: date(), receivedTime: "00:00" })
      await expect(masterPage.getByRole("dialog").getByText("00:00 МСК", { exact: true })).toBeVisible()
      const { number } = saved

      const coordinatorPage = await coordinator.newPage()
      await openWorkspaceTool(coordinatorPage, "Назначение исполнителей")
      await expect(coordinatorPage.getByRole("heading", { name: "Замечания цеха", exact: true })).toBeVisible()
      await openNotice(coordinatorPage, `Новое замечание № ${number}(?!\\d)`)
      await expect(coordinatorPage).toHaveURL(new RegExp(`${register}\\?remark=${id}$`))
      await coordinatorPage.getByRole("button", { name: "Назначить исполнителя" }).click()
      const { technologists } = await (await coordinator.request.get(path)).json() as { technologists: ShopRemarkTechnologist[] }
      const assignee = technologists.find(({ id: userId }) => userId === testConfig().technologistIds[0])!
      const { items: departments } = await (await admin.request.get("/api/admin/departments")).json() as AdminDepartmentsResponse
      const assignedDepartment = departments.find(({ id: departmentId }) => departmentId === assignee.departmentId)
      const departmentLabel = assignedDepartment?.parentName ? `${assignedDepartment.name} · ${assignedDepartment.parentName}` : assignedDepartment?.name ?? "Без подразделения"
      const assigneeChoice = coordinatorPage.getByRole("combobox", { name: "Исполнитель", exact: true })
      await expect(assigneeChoice).toBeDisabled()
      await coordinatorPage.getByRole("combobox", { name: "Подразделение назначения", exact: true }).click()
      await coordinatorPage.getByRole("option", { name: departmentLabel, exact: true }).click()
      await assigneeChoice.click()
      for (const other of technologists.filter(({ departmentId }) => departmentId !== assignee.departmentId)) {
        await expect(coordinatorPage.getByRole("option", { name: other.name, exact: true })).toHaveCount(0)
      }
      await coordinatorPage.getByRole("option", { name: assignee.name, exact: true }).click()
      await coordinatorPage.getByLabel("Плановая дата", { exact: true }).fill(date())
      await coordinatorPage.getByLabel("Решение координатора").fill("Проверить настройку печати")
      await coordinatorPage.getByRole("button", { name: "Сохранить назначение" }).click()
      await expect(coordinatorPage.getByRole("dialog").getByText("Назначено", { exact: true })).toBeVisible()
      expect(await detail(coordinator.request, id)).toMatchObject({
        assigneeDepartmentId: assignee.departmentId, assigneeDepartmentName: assignedDepartment?.name ?? "Без подразделения",
      })

      const techPage = await technologist.newPage()
      await openWorkspaceTool(techPage, "Отработка замечаний")
      await expect(techPage.getByRole("link", { name: `Открыть замечание № ${number}`, exact: true })).toBeVisible()
      await openNotice(techPage, `Вам назначено замечание № ${number}(?!\\d)`)
      await techPage.getByRole("button", { name: "Взять в работу", exact: true }).click()
      await techPage.getByRole("button", { name: "Завершить отработку" }).click()
      await techPage.getByLabel("Что сделано").fill("Исправлены параметры печати")
      await techPage.getByRole("button", { name: "Завершить", exact: true }).click()
      await expect(techPage.getByRole("dialog").getByText("Отработано", { exact: true }).first()).toBeVisible()

      await masterPage.setViewportSize({ width: 375, height: 812 })
      const legacyParams = new URLSearchParams({ scope: "all", q: input.article, remark: id })
      const legacy = await master.request.get(`/shop-remarks?${legacyParams}`, { maxRedirects: 0 })
      expect(legacy.status()).toBe(307)
      const target = new URL(legacy.headers().location, e2eBaseURL())
      expect(target.pathname).toBe(register)
      expect(Object.fromEntries(target.searchParams)).toEqual(Object.fromEntries(legacyParams))
      await masterPage.goto(`${register}?scope=all&q=${encodeURIComponent(input.article)}`)
      const rowLink = masterPage.getByRole("link", { name: `Открыть замечание № ${number}`, exact: true })
      await expect(rowLink.getByText("00:00 МСК", { exact: true })).toBeVisible()
      await rowLink.click()
      const panel = masterPage.getByRole("dialog", { name: `Замечание № ${number}`, exact: true })
      await expect(panel.getByText("Исправлены параметры печати")).toBeVisible()
      expect((await panel.boundingBox())?.width).toBeCloseTo(375, 0)
      expect(await masterPage.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
      await masterPage.keyboard.press("Escape")
      await expect(panel).toHaveCount(0)
      await expect(masterPage.getByRole("searchbox", { name: "Поиск замечаний" })).toHaveValue(input.article)

      const notices = await (await master.request.get("/api/notifications")).json()
      expect(notices.items.filter(({ entityId }: { entityId: string }) => entityId === id).map(({ type }: { type: string }) => type))
        .toEqual(["shop_remark_resolved", "shop_remark_started"])
    } finally {
      await Promise.all([master.close(), coordinator.close(), technologist.close(), admin.close()])
    }
  })

  test("сотрудник без назначения видит пустое ЦРП и может открыть сохранённые адреса", async ({ browser }) => {
    const employee = await signIn(browser, "employee")
    try {
      const page = await employee.newPage()
      await page.goto(workspace)
      const sidebar = page.locator("aside nav")
      const workspaceLink = sidebar.getByRole("link", { name: "Цифровое рабочее пространство", exact: true })
      const hiddenPaths = ["/protocols", "/chat", "/structure", "/about", "/calendar", "/knowledge", "/tasks", "/contacts"]
      const hiddenLabels = /Протоколы|Чат|Структура|О компании|Календарь|Библиотека|Сотрудники|Справочник|Задачи/
      await expect(workspaceLink).toBeVisible()
      await expect(sidebar.getByRole("link", { name: hiddenLabels })).toHaveCount(0)
      await expect(page.getByRole("heading", { name: "Инструменты пока не назначены" })).toBeVisible()
      await expect(page.getByRole("link", { name: /^Замечания цеха/ })).toHaveCount(0)

      await page.getByRole("button", { name: "Поиск и быстрые действия" }).click()
      const palette = page.getByRole("dialog")
      await expect(palette.getByRole("option", { name: hiddenLabels })).toHaveCount(0)
      const search = palette.getByPlaceholder("Куда перейти или что сделать?")
      for (const phrase of ["ЦРП", "Цифровое рабочее пространство"]) {
        await search.fill(phrase)
        await expect(palette.getByRole("option", { name: "Цифровое рабочее пространство", exact: true })).toBeVisible()
      }
      await page.keyboard.press("Escape")

      await page.setViewportSize({ width: 375, height: 812 })
      await page.getByRole("button", { name: "Открыть меню" }).click()
      await expect(workspaceLink).toBeInViewport()
      await expect(sidebar.getByRole("link", { name: hiddenLabels })).toHaveCount(0)
      await page.goto("/contacts")
      await expect(page.getByRole("link", { name: "Подробнее" }).first()).toBeVisible()
      await expect(page.getByRole("link", { name: /^Написать/ })).toHaveCount(0)
      await page.getByRole("link", { name: "Подробнее" }).first().click()
      await expect(page.getByRole("link", { name: "Email" })).toBeVisible()
      await expect(page.getByRole("link", { name: /^Написать/ })).toHaveCount(0)

      const responses = await Promise.all(hiddenPaths.map((href) => employee.request.get(href, { maxRedirects: 0 })))
      expect(responses.map((response) => response.status())).toEqual(hiddenPaths.map(() => 200))
      await page.goto(register)
      await expect(page.getByRole("heading", { name: "Недостаточно прав доступа" })).toBeVisible()
    } finally {
      await employee.close()
    }
  })

  test("главная показывает новости, коллег, справочник и те же счётчики, что ЦРП", async ({ browser }) => {
    const [master, executor] = await Promise.all([signIn(browser, "master"), signIn(browser, "technologist")])
    try {
      for (const context of [master, executor]) {
        const active = await context.request.get(`${path}?scope=open`)
        expect(active.ok()).toBe(true)
        const { total } = await active.json()
        const count = new RegExp(`^${total} активн`)
        const page = await context.newPage()
        await page.goto("/dashboard")
        await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible()
        await expect(page.getByRole("heading", { name: "Последние новости" })).toBeVisible()
        const colleagues = page.getByRole("region", { name: "Коллеги" })
        await expect(colleagues.locator('a[href^="/contacts/"]')).toHaveCount(5)
        const directory = colleagues.getByRole("link", { name: "Справочник", exact: true })
        await expect(directory).toHaveAttribute("href", "/contacts")
        await expect(page.getByRole("heading", { name: /Штат по отделам|Задачи по статусам|Именинники/ })).toHaveCount(0)
        const remarks = page.getByRole("link", { name: /^Замечания цеха/ })
        await expect(remarks.getByText(count)).toBeVisible()
        const news = page.getByRole("region", { name: "Последние новости" })
        const [remarksBox, newsBox, colleaguesBox] = await Promise.all([
          remarks.boundingBox(), news.boundingBox(), colleagues.boundingBox(),
        ])
        expect(remarksBox?.x).toBeCloseTo(newsBox?.x ?? 0, 1)
        expect(remarksBox?.width).toBeCloseTo(newsBox?.width ?? 0, 1)
        expect(colleaguesBox?.y).toBeCloseTo(remarksBox?.y ?? 0, 1)
        expect(colleaguesBox!.x).toBeGreaterThan(remarksBox!.x + remarksBox!.width)

        await page.setViewportSize({ width: 375, height: 812 })
        const [mobileRemarks, mobileNews, mobileColleagues] = await Promise.all([
          remarks.boundingBox(), news.boundingBox(), colleagues.boundingBox(),
        ])
        expect(mobileColleagues?.x).toBeCloseTo(mobileRemarks?.x ?? 0, 1)
        expect(mobileNews!.y).toBeGreaterThan(mobileRemarks!.y + mobileRemarks!.height)
        expect(mobileColleagues!.y).toBeGreaterThan(mobileNews!.y + mobileNews!.height)
        await directory.click()
        await expect(page.getByRole("heading", { name: "Справочник сотрудников" })).toBeVisible()

        await page.goto(workspace)
        const tool = page.getByRole("link", { name: /^Замечания цеха/ })
        await expect(tool.getByText(count)).toBeVisible()
        if (total > 0) await expect(tool.getByText(count)).toHaveClass(/bg-orange-100/)
      }
    } finally {
      await Promise.all([master.close(), executor.close()])
    }
  })

  for (const width of [1920, 375]) {
    test(`регистрация без модели, с JPEG, PNG и без вложений (${width}px)`, async ({ browser }) => {
      test.skip(process.env.SHOP_REMARKS_S3_E2E !== "true", "Нужен отдельный тестовый бакет S3")
      const master = await signIn(browser, "master")
      try {
        const page = await master.newPage()
        await page.setViewportSize({ width, height: width === 375 ? 812 : 1080 })
        const image = sharp({ create: { width: 80, height: 60, channels: 3, background: "white" } })
        for (const attachment of [
          { name: "Чертёж.JPG", mimeType: "image/jpeg", buffer: await image.jpeg().toBuffer() },
          { name: "Чертёж.png", mimeType: "image/png", buffer: await image.png().toBuffer() },
          null,
        ]) {
          await page.goto(register)
          await page.getByRole("button", { name: "Зарегистрировать замечание", exact: true }).click()
          const form = page.getByRole("dialog", { name: "Новое замечание" })
          await form.getByLabel("Артикул или объект").fill(randomUUID())
          await form.getByLabel("Описание замечания").fill("Проверка регистрации без модели")
          await form.getByRole("combobox", { name: "Тип замечания" }).click()
          await page.getByRole("option", { name: "Печать заданий" }).click()
          if (attachment) {
            await form.getByLabel("КД в PDF").setInputFiles(attachment)
            await form.getByLabel("Ревизия КД").fill("А")
          }
          await expect(form.getByLabel("Ревизия модели")).toBeDisabled()
          expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
          const created = page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === "POST")
          await form.getByRole("button", { name: "Зарегистрировать", exact: true }).click()
          const response = await created
          expect(response.status()).toBe(201)
          const { id } = (await response.json()).item
          const { registrationFiles } = await detail(master.request, id)
          expect(registrationFiles).toHaveLength(attachment ? 1 : 0)
          if (attachment) {
            const download = await master.request.get(`${path}/${id}/files/${registrationFiles[0].id}/download`)
            expect(download.headers()["content-type"]).toBe(attachment.mimeType)
            expect(await download.body()).toEqual(attachment.buffer)
          }
        }
      } finally {
        await master.close()
      }
    })
  }

  test("исходные КД и модель сохраняются отдельно от файлов результата", async ({ browser }) => {
    test.skip(process.env.SHOP_REMARKS_S3_E2E !== "true", "Для загрузки укажите отдельный тестовый бакет S3")
    const [master, coordinator, executor, outsider] = await Promise.all([
      signIn(browser, "master"), signIn(browser, "coordinator"), signIn(browser, "technologist"), signIn(browser, "employee"),
    ])
    try {
      const input = createPayload("Выпустить обновлённые КД и модель")
      const sourceDrawing = { name: "source.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") }
      const sourceModel = { name: "source.step", mimeType: "application/octet-stream", buffer: Buffer.from("ISO-10303-21;\nEND-ISO-10303-21;\n") }
      expect((await outsider.request.post(`${path}/registration-files/presign`, { data: {
        kind: "drawing", fileName: sourceDrawing.name, sizeBytes: sourceDrawing.buffer.byteLength, requestId: input.requestId,
      } })).status()).toBe(403)

      const registration = await master.newPage()
      await registration.goto(register)
      await registration.getByRole("button", { name: "Зарегистрировать замечание", exact: true }).click()
      const form = registration.getByRole("dialog", { name: "Новое замечание" })
      await form.getByLabel("Артикул или объект").fill(input.article)
      await form.getByLabel("Описание замечания").fill(input.description)
      await form.getByRole("combobox", { name: "Тип замечания" }).click()
      await registration.getByRole("option", { name: "Печать заданий" }).click()
      const sourceFiles = form.getByRole("group", { name: "Исходные файлы" })
      await sourceFiles.getByLabel("КД в PDF").setInputFiles(sourceDrawing)
      await sourceFiles.getByLabel("Ревизия КД").fill("A.01")
      await sourceFiles.getByLabel("3D-модель в STEP/STP").setInputFiles(sourceModel)
      await sourceFiles.getByLabel("Ревизия модели").fill("B.01")
      const createdRequest = registration.waitForResponse((response) => new URL(response.url()).pathname === path && response.request().method() === "POST")
      await form.getByRole("button", { name: "Зарегистрировать", exact: true }).click()
      const created = await createdRequest
      expect(created.status()).toBe(201)
      const { id } = (await created.json()).item
      const remarkPath = `${path}/${id}`
      const presignPath = `${remarkPath}/result-files/presign`
      await expect(registration.getByRole("list", { name: "Исходные файлы" }).getByText("Ревизия A.01", { exact: true })).toBeVisible()
      const repeat = await master.request.post(path, { data: created.request().postDataJSON() })
      expect(repeat.status()).toBe(200)
      expect((await repeat.json()).item.id).toBe(id)
      const original = await detail(master.request, id)
      expect(original.status).toBe("new")
      expect(original.registrationFiles).toHaveLength(2)
      expect(original.resultFiles).toEqual([])
      const sourceDownload = `${remarkPath}/files/${original.registrationFiles[0].id}/download`
      expect((await outsider.request.get(sourceDownload, { maxRedirects: 0 })).status()).toBe(403)
      const authorizedDownload = await coordinator.request.get(sourceDownload)
      expect(await authorizedDownload.body()).toEqual(sourceDrawing.buffer)
      const [assigneeId] = testConfig().technologistIds
      expect((await coordinator.request.patch(remarkPath, { data: { action: "assign", version: 1, assigneeId, plannedDate: date() } })).status()).toBe(200)
      expect((await executor.request.patch(remarkPath, { data: { action: "start", version: 2 } })).status()).toBe(200)

      const drawing = {
        name: "Кронштейн.jpeg", mimeType: "image/jpeg",
        buffer: await sharp({ create: { width: 100, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer(),
      }
      const model = { name: "bracket.stp", mimeType: "application/octet-stream", buffer: Buffer.from("ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n") }
      const drawingMeta = { kind: "drawing", fileName: drawing.name, sizeBytes: drawing.buffer.byteLength, version: 3 }
      expect((await coordinator.request.post(presignPath, { data: drawingMeta })).status()).toBe(403)
      expect((await executor.request.post(presignPath, { data: { ...drawingMeta, fileName: "wrong.step" } })).status()).toBe(400)

      const bogus = await executor.request.post(presignPath, { data: drawingMeta })
      expect(bogus.ok()).toBe(true)
      const upload = (await bogus.json()).item
      const wrongBytes = Buffer.alloc(drawing.buffer.byteLength, 32)
      wrongBytes.set([0xff, 0xd8, 0xff])
      const put = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": upload.contentType }, body: wrongBytes })
      expect(put.ok).toBe(true)
      const badResolve = await executor.request.patch(remarkPath, { data: {
        action: "resolve", version: 3, actualDate: date(), resolution: "Проверка формата",
        resultFiles: [{ kind: "drawing", fileName: drawing.name, revision: "A.02", uploadId: upload.uploadId }],
      } })
      expect(badResolve.status()).toBe(400)
      expect(await detail(executor.request, id)).toMatchObject({ status: "in_progress", version: 3, resultFiles: [] })

      const page = await executor.newPage()
      await page.goto(`${register}?remark=${id}`)
      await page.getByRole("button", { name: "Завершить отработку" }).click()
      await page.getByLabel("Что сделано").fill("Обновили чертёж и модель кронштейна")
      await page.getByLabel("КД в PDF").setInputFiles(drawing)
      await expect(page.getByLabel("Ревизия КД")).toHaveAttribute("required", "")
      await page.getByLabel("Ревизия КД").fill("A.02")
      await page.getByLabel("3D-модель в STEP/STP").setInputFiles(model)
      await page.getByLabel("Ревизия модели").fill("B.03")
      const submit = page.getByRole("button", { name: "Завершить", exact: true })
      for (const viewport of [{ width: 1920, height: 1080 }, { width: 375, height: 812 }]) {
        await page.setViewportSize(viewport)
        await submit.scrollIntoViewIfNeeded()
        await expect(submit).toBeInViewport()
        expect(await page.getByRole("dialog").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      }
      await submit.click()
      await expect(page.getByRole("dialog").getByText("Ревизия B.03", { exact: true })).toBeVisible()

      const masterPage = await master.newPage()
      await masterPage.goto(`${register}?remark=${id}`)
      const files = masterPage.getByRole("list").filter({ has: masterPage.getByRole("link", { name: `Скачать КД ${drawing.name}` }) })
      await expect(files.getByText("Ревизия A.02", { exact: true })).toBeVisible()
      await expect(files.getByText("Ревизия B.03", { exact: true })).toBeVisible()
      const saved = await detail(master.request, id)
      expect(saved.status).toBe("resolved")
      expect(saved.registrationFiles).toEqual(original.registrationFiles)
      expect(saved.history[0].details.resultFiles).toEqual([
        { kind: "drawing", fileName: drawing.name, revision: "A.02" },
        { kind: "model", fileName: model.name, revision: "B.03" },
      ])
      for (const [file, source] of [[saved.resultFiles[0], drawing], [saved.resultFiles[1], model]]) {
        expect(file).not.toHaveProperty("objectKey")
        const downloadPath = `${remarkPath}/result-files/${file.id}/download`
        expect((await outsider.request.get(downloadPath, { maxRedirects: 0 })).status()).toBe(403)
        const download = await coordinator.request.get(downloadPath)
        expect(download.ok()).toBe(true)
        expect(await download.body()).toEqual(source.buffer)
        expect(download.headers()["content-disposition"]).toContain("attachment")
      }
    } finally {
      await Promise.all([master.close(), coordinator.close(), executor.close(), outsider.close()])
    }
  })

  test("повтор формы, конфликт версий и переназначение сохраняют права и историю", async ({ browser }) => {
    const [master, coordinator, technologist, alternate, outsider] = await Promise.all([
      signIn(browser, "master"), signIn(browser, "coordinator"), signIn(browser, "technologist"),
      signIn(browser, "alternate"), signIn(browser, "employee"),
    ])
    try {
      expect((await outsider.request.get(path)).status()).toBe(403)
      const outsiderPage = await outsider.newPage()
      await outsiderPage.goto(register)
      await expect(outsiderPage.getByRole("heading", { name: "Недостаточно прав доступа" })).toBeVisible()
      await expect(outsiderPage.getByRole("link", { name: /^Замечания цеха/ })).toHaveCount(0)

      const input = { ...createPayload("Проверить повторную регистрацию"), receivedDate: date(-2) }
      expect((await outsider.request.post(path, { data: input })).status()).toBe(403)
      const duplicate = await Promise.all([master.request.post(path, { data: input }), master.request.post(path, { data: input })])
      expect(duplicate.map((response) => response.status()).sort()).toEqual([200, 201])
      const [created, retried] = await Promise.all(duplicate.map(async (response) => (await response.json()).item))
      expect(created.id).toBe(retried.id)
      const id: string = created.id
      const notices = await (await coordinator.request.get("/api/notifications")).json()
      expect(notices.items.filter(({ entityId }: { entityId: string }) => entityId === id)).toHaveLength(1)
      const list = await (await master.request.get(path, { params: { q: input.article } })).json()
      expect(list.items).toHaveLength(1)
      expect(list.items[0]).not.toHaveProperty("reporter")
      expect(list.items[0].receivedDate).toBe(date())
      expect((await technologist.request.get(`${path}/${id}`)).status()).toBe(200)

      const [first, second] = testConfig().technologistIds
      const patch = (data: object) => coordinator.request.patch(`${path}/${id}`, { data })
      expect((await patch({ action: "assign", version: 1, assigneeId: first, plannedDate: date() })).status()).toBe(200)
      expect((await technologist.request.patch(`${path}/${id}`, { data: { action: "start", version: 2 } })).status()).toBe(200)
      const race = await Promise.all(["Пересмотр срока", "Проверка оборудования"].map((reason) => (
        patch({ action: "change_due", version: 3, plannedDate: date(1), reason })
      )))
      expect(race.map((response) => response.status()).sort()).toEqual([200, 409])
      expect((await patch({ action: "assign", version: 4, assigneeId: second, plannedDate: date(1) })).status()).toBe(200)
      expect((await technologist.request.get(`${path}/${id}`)).status()).toBe(200)
      expect((await technologist.request.patch(`${path}/${id}`, { data: { action: "start", version: 5 } })).status()).toBe(403)
      expect((await detail(alternate.request, id)).status).toBe("assigned")
      expect((await patch({ action: "reject", version: 5, reason: " " })).status()).toBe(400)
      expect((await patch({ action: "reject", version: 5, reason: "Дублирующая запись" })).status()).toBe(200)
      expect((await patch({ action: "handoff", version: 6, handoffDate: date() })).status()).toBe(200)
      expect((await patch({ action: "handoff", version: 7, handoffDate: date(), noticeNumber: "ИИ-2026-07" })).status()).toBe(200)
      const item = await detail(master.request, id)
      expect(item).toMatchObject({ status: "rejected", handoffDate: date(), noticeNumber: "ИИ-2026-07" })
      expect(item.history.find(({ kind }: { kind: string }) => kind === "reassign").details).toMatchObject({
        previousAssigneeDepartment: expect.any(String), assigneeDepartment: expect.any(String),
      })
      expect(item.history.map(({ kind }: { kind: string }) => kind))
        .toEqual(["handoff", "handoff", "reject", "reassign", "change_due", "start", "assign", "create"])
    } finally {
      await Promise.all([master.close(), coordinator.close(), technologist.close(), alternate.close(), outsider.close()])
    }
  })

  test("дата защищена в API, новые категории сохраняются и доступны в фильтре", async ({ browser }) => {
    const master = await signIn(browser, "master")
    try {
      const article = `Категории ${randomUUID()}`
      const categories = ["engineering_documents", "cost_reduction", "manufacturability",
        "engineering_documents_update", "engineering_documents_development"] as const
      for (const category of categories) {
        const input = { ...createPayload("Проверка категорий замечания"), article, category }
        const response = await master.request.post(path, { data: input })
        expect(response.status()).toBe(201)
        const { id } = (await response.json()).item
        expect(await detail(master.request, id)).toMatchObject({ category, receivedDate: date() })

        if (category === "engineering_documents") {
          const edit = { action: "edit", version: 1, article, category: "technology", description: input.description }
          expect((await master.request.patch(`${path}/${id}`, { data: { ...edit, receivedDate: date(-1) } })).status()).toBe(400)
          expect(await detail(master.request, id)).toMatchObject({ category: "engineering_documents", receivedDate: date(), version: 1 })
          expect((await master.request.patch(`${path}/${id}`, { data: { ...edit, category: "cost_reduction" } })).status()).toBe(200)
          expect(await detail(master.request, id)).toMatchObject({ category: "cost_reduction", receivedDate: date(), version: 2 })
          expect((await master.request.patch(`${path}/${id}`, { data: { ...edit, category, version: 2 } })).status()).toBe(200)
        }
        const listed = await (await master.request.get(path, { params: { q: article, category } })).json()
        expect(listed.items.map((item: { id: string }) => item.id)).toEqual([id])
      }

      const page = await master.newPage()
      await page.goto(`${register}?q=${encodeURIComponent(article)}`)
      await page.getByText("Фильтры", { exact: true }).click()
      await page.getByRole("combobox", { name: "Тип замечания" }).click()
      for (const category of categories) {
        await expect(page.getByRole("option", { name: SHOP_REMARK_CATEGORY_LABEL[category], exact: true })).toBeAttached()
      }
      const name = SHOP_REMARK_CATEGORY_LABEL.engineering_documents_development
      await page.getByRole("option", { name, exact: true }).click()
      await page.getByRole("button", { name: "Применить фильтры" }).click()
      await expect(page.getByRole("link", { name: /^Открыть замечание/ })).toHaveCount(1)
      await expect(page.getByRole("cell", { name, exact: true })).toBeVisible()
    } finally {
      await master.close()
    }
  })
})
