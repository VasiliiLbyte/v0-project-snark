import { expect, test } from "@playwright/test"
import sharp from "sharp"
import { credentialsFor, loginViaApi } from "./helpers/auth"

for (const width of [1920, 1280, 375]) {
  test(`фото целиком в редакторе, круглый аватар после применения (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 812 })
    await loginViaApi(page.context(), credentialsFor("department_head"))
    await page.goto("/profile")
    await page.getByRole("button", { name: "Редактировать", exact: true }).click()

    const profile = page.getByRole("dialog", { name: "Редактирование профиля" })
    const photo = await sharp({ create: { width: 720, height: 360, channels: 3, background: "#e03030" } }).png().toBuffer()
    await profile.locator('input[type="file"]').setInputFiles({ name: "wide.png", mimeType: "image/png", buffer: photo })

    const editor = page.getByRole("dialog", { name: "Редактирование фото" })
    const preview = editor.getByRole("group", { name: "Положение фото" })
    const image = preview.getByRole("img", { name: "Предпросмотр" })
    await expect(image).toHaveCSS("object-fit", "contain")
    const frame = await preview.screenshot({ animations: "disabled" })
    const { data, info } = await sharp(frame).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    // The photo must still be visible to the left and right of the crop circle.
    for (const position of [0.08, 0.92]) {
      const pixel = (Math.floor(info.height * 0.5) * info.width + Math.floor(info.width * position)) * info.channels
      expect(data[pixel]).toBeGreaterThan(180)
      expect(data[pixel + 1]).toBeLessThan(90)
    }

    await preview.press("ArrowRight")
    await expect(image).not.toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)")
    const zoom = editor.getByRole("slider", { name: "Масштаб фото" })
    await zoom.press("End")
    await expect(zoom).toHaveAttribute("aria-valuenow", "300")
    await editor.getByRole("button", { name: "Применить" }).click()
    await expect(editor).toHaveCount(0)

    const applied = profile.getByRole("img", { name: /^Фото/ })
    const avatar = await applied.evaluate(async (element: HTMLImageElement) => {
      const response = await fetch(element.src)
      const blob = await response.blob()
      const image = await createImageBitmap(blob)
      const canvas = document.createElement("canvas")
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext("2d")!
      context.drawImage(image, 0, 0)
      return {
        type: blob.type,
        size: image.width,
        corner: context.getImageData(0, 0, 1, 1).data[3],
        center: context.getImageData(256, 256, 1, 1).data[3],
      }
    })
    expect(avatar).toEqual({ type: "image/png", size: 512, corner: 0, center: 255 })

    if (process.env.PROFILE_AVATAR_SAVE_E2E !== "true") return
    const headerPhoto = page.getByRole("banner").getByRole("img", { name: /^Фото/ })
    const previous = await headerPhoto.count() ? await headerPhoto.getAttribute("src") : null
    await profile.getByRole("button", { name: "Сохранить", exact: true }).click()
    await expect(profile).toBeHidden()
    await expect(headerPhoto).toBeVisible()
    await expect.poll(() => headerPhoto.getAttribute("src")).not.toBe(previous)
    const saved = await headerPhoto.getAttribute("src")
    await page.goto("/dashboard")
    await expect(headerPhoto).toHaveAttribute("src", saved!)
    await expect.poll(() => headerPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    await expect(page.locator("main time").filter({ hasText: /МСК/ })).toHaveText(/\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} МСК/)
    expect(await page.locator("main").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  })
}

test("поддержка скрыта из меню и поиска, форма обратной связи доступна", async ({ page }) => {
  await loginViaApi(page.context(), credentialsFor("department_head"))
  await page.goto("/dashboard")
  await expect(page.getByRole("navigation").getByRole("link", { name: "Поддержка" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Замечания и предложения" })).toBeVisible()
  await page.getByRole("button", { name: "Поиск и быстрые действия" }).click()
  await page.getByPlaceholder("Куда перейти или что сделать?").fill("поддержка")
  await expect(page.getByText("Ничего не найдено.")).toBeVisible()
})
