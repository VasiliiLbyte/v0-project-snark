import { expect, test } from "@playwright/test"
import { credentialsFor, loginViaApi } from "./helpers/auth"

const endpoint = "/api/users/activity"

test("отметку ставит сервер только для текущего пользователя", async ({ page, request }) => {
  expect((await request.post(endpoint, { data: { active: true, ids: [] } })).status()).toBe(401)
  await loginViaApi(page.context(), credentialsFor("department_head"))
  const forged = await page.request.post(endpoint, { data: { active: true, ids: [], lastSeenAt: 1 } })
  expect(forged.status()).toBe(400)
})

for (const width of [1920, 375]) {
  test(`коллега видит активность отдельно от рабочего статуса (${width}px)`, async ({ page, browser }) => {
    const employee = await browser.newContext({ baseURL: test.info().project.use.baseURL })
    try {
      await loginViaApi(employee, credentialsFor("department_head"))
      const own = await employee.newPage()
      const report = own.waitForResponse(r => r.url().endsWith(endpoint) && r.request().postDataJSON().active)
      await own.goto("/dashboard")
      expect((await report).ok()).toBe(true)
      await loginViaApi(page.context(), credentialsFor("admin"))
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1080 })
      await page.goto("/contacts?search=" + encodeURIComponent(credentialsFor("department_head").email))
      await expect(page.getByRole("main").getByText("В сети", { exact: true })).toBeVisible()
      await expect(page.getByRole("main").getByText(/^(В офисе|На удалёнке|В отпуске)$/)).toBeVisible()
      expect(await page.locator("main").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.getByRole("link", { name: "Подробнее" }).click()
      await expect(page.getByRole("heading", { name: "Карточка сотрудника" })).toBeVisible()
      await expect(page.getByRole("main").getByText("В сети", { exact: true })).toHaveAttribute("title", /МСК/)
      expect(await page.locator("main").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.goto("/dashboard")
      const colleagues = page.getByRole("region", { name: "Коллеги" })
      await expect(colleagues).toBeVisible()
      expect(await page.locator("main").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await colleagues.scrollIntoViewIfNeeded()
      const ids = await colleagues.locator('a[href^="/contacts/"]').evaluateAll(links =>
        links.map(link => link.getAttribute("href")!.split("/").pop()))
      const response = await page.request.post(endpoint, { data: { active: false, ids } })
      expect(response.ok()).toBe(true)
      const { seen } = await response.json()
      await expect(colleagues.locator("time")).toHaveCount(Object.keys(seen).length)
      await expect(colleagues.getByRole("link", { name: "Справочник" })).toBeInViewport()
    } finally {
      await employee.close()
    }
  })
}
