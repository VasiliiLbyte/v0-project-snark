import { expect, type Page } from "@playwright/test"

type Capture = (page: Page, name: string) => Promise<void>
export async function checkReader(page: Page, shot: string, capture: Capture) {
  const toolbarSearch = page.getByLabel("Поиск по альбому", { exact: true })
  const sheet = page.locator("#sheet-112")
  const scroll = () => page.locator("main").evaluate((el) => el.scrollTop)
  const open = page.getByRole("button", { name: "Оглавление и поиск" })
  const drawer = page.getByRole("dialog", { name: "Оглавление", exact: true })
  await sheet.evaluate((el) => el.scrollIntoView({ block: "start" }))
  await page.locator("main").evaluate((el) => {
    el.scrollTop += 320
  })
  const start = await scroll()
  await open.click()
  await expect(drawer.locator('[aria-current="page"]')).toBeInViewport()
  await expect(drawer.locator('[aria-current="page"]')).toContainText("112")
  await capture(page, shot + "-drawer")
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect.poll(scroll).toBeCloseTo(start, 0)
  await open.click()
  await drawer.getByRole("button", { name: "Вернуться к чтению" }).click()
  await expect(drawer).toHaveCount(0)
  await expect.poll(scroll).toBeCloseTo(start, 0)
  await open.click()
  await drawer.getByLabel("Поиск в альбоме").fill("ИК-55")
  await drawer.getByRole("button", { name: /12 10103 Изоляционная/ }).click()
  await expect(drawer).toHaveCount(0)
  await expect(page.locator("#sheet-12")).toBeInViewport()
  await page.getByRole("button", { name: "К стр. 112", exact: true }).click()
  await expect.poll(scroll).toBeCloseTo(start, 0)
  await toolbarSearch.fill("несуществующее изделие 000")
  await expect(page.getByText(/Ничего не найдено. Измените/)).toBeVisible()
  await toolbarSearch.fill("ик-55")
  await capture(page, shot + "-search")
  await toolbarSearch.press("Enter")
  await expect(page.locator("#sheet-12")).toBeInViewport()
  await page.getByRole("button", { name: "Очистить поиск" }).click()
  await toolbarSearch.fill("не менее 2,5")
  await page.getByRole("button", { name: /10 10101 Болт/ }).click()
  const target = page.locator("#sheet-10")
  await expect(target).toBeInViewport()
  await page.getByRole("button", { name: "Очистить поиск" }).click()
  await target.evaluate((el) => el.scrollIntoView({ block: "start" }))
  const heading = target.locator('[data-block="nm"]')
  const height = async () => (await heading.boundingBox())!.height
  const original = await height()
  await page.getByRole("button", { name: "Увеличить листы" }).click()
  await expect.poll(height).toBeGreaterThan(original)
  const slider = page.getByRole("slider", { name: "Масштаб листов в процентах" })
  await slider.press("End")
  await expect(slider).toHaveValue("200")
  await expect(target).toBeInViewport()
  await capture(page, shot + "-zoom")
  await page.getByRole("button", { name: /Сбросить масштаб листов/ }).click()
  await expect(slider).toHaveValue("100")
  await expect.poll(height).toBeCloseTo(original, 0)
  await expect(target).toBeInViewport()
}

export async function checkDrawing(page: Page, shot: string, capture: Capture) {
  const surface = page.getByRole("button", { name: "Положение метки" })
  const dialog = page.getByRole("dialog")
  const reset = dialog.getByRole("button", { name: "Сбросить масштаб рисунка" })
  const marker = dialog.locator('[data-pin="selected"]')
  const coordinates = () => marker.evaluate((el) => [el.style.left, el.style.top])
  const initial = await coordinates()
  await surface.scrollIntoViewIfNeeded()
  const rect = (await surface.boundingBox())!
  const x = rect.x + rect.width * 0.48,
    y = rect.y + Math.min(85, rect.height * 0.45)
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, -450)
  await expect(reset).not.toHaveText("100%")
  const scroller = surface.locator("..")
  const before = await scroller.evaluate((el) => el.scrollLeft)
  await page.mouse.down()
  await page.mouse.move(x - 55, y, { steps: 5 })
  await page.mouse.up()
  await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before)
  expect(await coordinates()).toEqual(initial)
  await capture(page, shot + "-pan")
  await reset.click()
  await expect(reset).toHaveText("100%")
  expect(await coordinates()).toEqual(initial)
  if (page.context().browser()?.browserType().name() === "chromium") {
    const cdp = await page.context().newCDPSession(page)
    await surface.scrollIntoViewIfNeeded()
    const box = (await surface.boundingBox())!
    const cx = box.x + box.width / 2,
      cy = box.y + Math.min(80, box.height / 2)
    const fingers = (span: number) => [
      { x: cx - span, y: cy, id: 1 },
      { x: cx + span, y: cy, id: 2 },
    ]
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(24) })
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(55) })
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await cdp.detach()
    await expect(reset).not.toHaveText("100%")
    expect(await coordinates()).toEqual(initial)
    await reset.click()
  }
}
