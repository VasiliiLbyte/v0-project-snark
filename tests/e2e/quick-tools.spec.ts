import { expect, test } from "@playwright/test"
import { credentialsFor, loginViaApi } from "./helpers/auth"

const launcherName = "Быстрые инструменты"
const feedbackName = "Замечания и предложения"

test.beforeEach(async ({ page }) => {
  await loginViaApi(page.context(), credentialsFor("department_head"))
})

test("быстрые инструменты открываются поверх формы и сохраняют черновик", async ({ page }) => {
  await page.goto("/profile")
  await page.getByRole("button", { name: "Редактировать", exact: true }).click()

  const edit = page.getByRole("dialog", { name: "Редактирование профиля" })
  const phone = edit.getByLabel("Телефон")
  const draft = "+7 (900) 123-45-67"
  await phone.fill(draft)

  const launcher = edit.getByRole("button", { name: launcherName })
  const tools = edit.getByRole("dialog", { name: launcherName })
  await launcher.focus()
  await page.keyboard.press("Enter")
  await expect(tools.getByRole("button", { name: feedbackName })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(tools).toBeHidden()
  await expect(launcher).toBeFocused()

  await launcher.click()
  await tools.getByRole("button", { name: feedbackName }).click()
  const feedback = page.getByRole("dialog", { name: feedbackName })
  await expect(feedback).toBeVisible()
  await feedback.getByLabel("Описание").fill("Проверка формы поверх черновика")
  await page.keyboard.press("Escape")

  await expect(feedback).toBeHidden()
  await expect(edit).toBeVisible()
  await expect(phone).toHaveValue(draft)
  await expect(launcher).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(edit).toBeHidden()
  await expect(page.getByRole("button", { name: launcherName })).toBeVisible()
})

test("положение и видимость кнопки сохраняются в браузере", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto("/dashboard")

  const launcher = page.getByRole("button", { name: launcherName })
  await expect(launcher).toBeVisible()
  const start = (await launcher.boundingBox())!
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(760, 350, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole("dialog", { name: launcherName })).toBeHidden()
  const moved = (await launcher.boundingBox())!
  expect(moved.x).toBeGreaterThan(start.x + 300)
  expect(moved.y).toBeLessThan(start.y - 200)

  await page.getByRole("link", { name: /^Мой профиль/ }).click()
  const preference = page.getByRole("switch", { name: "Показывать кнопку быстрых инструментов" })
  await expect(preference).toBeChecked()
  await expect.poll(async () => (await launcher.boundingBox())?.x).toBeCloseTo(moved.x)
  await page.reload()
  await expect.poll(async () => (await launcher.boundingBox())?.y).toBeCloseTo(moved.y)

  await preference.click()
  await expect(preference).not.toBeChecked()
  await expect(launcher).toHaveCount(0)
  await page.reload()
  await expect(preference).not.toBeChecked()
  await expect(launcher).toHaveCount(0)
  await expect(page.getByRole("button", { name: feedbackName, exact: true })).toBeVisible()

  await preference.click()
  await expect(launcher).toBeVisible()
  await expect.poll(async () => (await launcher.boundingBox())?.x).toBeCloseTo(moved.x)
  await launcher.focus()
  await page.keyboard.press("ArrowRight")
  await expect.poll(async () => (await launcher.boundingBox())?.x).toBeCloseTo(moved.x + 16)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(async () => {
    const box = await launcher.boundingBox()
    return !!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 375 && box.y + box.height <= 812
  }).toBe(true)
  await launcher.click()
  await page.getByRole("dialog", { name: launcherName }).getByRole("button", { name: feedbackName }).click()
  await expect(page.getByRole("dialog", { name: feedbackName })).toBeVisible()
})
