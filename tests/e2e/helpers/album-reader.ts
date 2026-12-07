import { expect, type Page } from "@playwright/test"

type Capture = (page: Page, name: string) => Promise<void>
// Some browsers centre controls before activating them. The sheet must stay put
// through that scroll request, focus restoration and the closing animation.
export async function checkSheetBoundary(page: Page, shot: string, capture: Capture) {
  const sheet = page.locator("#sheet-10")
  const top = () => sheet.evaluate((el) => el.getBoundingClientRect().top)
  const open = page.getByRole("button", { name: "Оглавление и поиск" })
  const drawer = page.getByRole("dialog", { name: "Оглавление", exact: true })
  await page.goto("/documents/contact-network#sheet-10")
  await expect(page.getByRole("button", { name: /Мои замечания ·/ })).toBeVisible()
  await expect(sheet).toBeInViewport()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const start = await top()
  const samePlace = async () => expect.poll(async () => Math.abs((await top()) - start)).toBeLessThanOrEqual(1)
  await open.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await open.click()
  await expect(drawer.locator('[aria-current="page"]')).toContainText("10101")
  await capture(page, shot + "-boundary")
  await drawer.getByRole("button", { name: "Вернуться к чтению" }).click()
  await expect(drawer).toHaveCount(0)
  await samePlace()
  const search = page.getByLabel("Поиск по альбому", { exact: true })
  await search.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await search.fill("ИК-55")
  await search.press("Enter")
  await expect(page.locator("#sheet-12")).toBeInViewport()
  const back = page.getByRole("button", { name: "К стр. 10", exact: true })
  await back.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await back.click()
  await samePlace()
  await page.getByRole("button", { name: "Очистить поиск" }).click()
  await samePlace()
  await capture(page, shot + "-returned")

  // Return to the same table row even if the user zoomed in on another sheet.
  const row = sheet.getByRole("row").nth(1)
  const line = await sheet.evaluate(
    (el) => el.closest("main")!.getBoundingClientRect().top + parseFloat(getComputedStyle(el).scrollMarginTop),
  )
  await row.evaluate((el, y) => {
    const rect = el.getBoundingClientRect()
    el.closest("main")!.scrollTop += rect.top + rect.height / 2 - y
  }, line)
  const middle = () =>
    row.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return rect.top + rect.height / 2
    })
  const before = await middle()
  await open.click()
  await drawer.getByLabel("Поиск в альбоме").fill("ИК-55")
  await drawer.getByRole("button", { name: /12 10103 Изоляционная/ }).click()
  await expect(drawer).toHaveCount(0)
  await page.getByRole("button", { name: "Увеличить листы" }).click()
  await back.click()
  await expect.poll(async () => Math.abs((await middle()) - before)).toBeLessThanOrEqual(2)
  await capture(page, shot + "-row")
  await page.getByRole("button", { name: /Сбросить масштаб листов/ }).click()
  await page.locator("#sheet-9").evaluate((el) => el.scrollIntoView({ block: "start" }))
  await open.click()
  await expect(drawer.locator('[aria-current="page"]')).toContainText("обзор группы")
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
}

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
