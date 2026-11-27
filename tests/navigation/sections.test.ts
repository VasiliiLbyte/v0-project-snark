import { describe, expect, it } from "vitest"
import { isVisiblePortalLink, WORKSPACE_PATH } from "@/lib/navigation/sections"
import { resolveSidebarItems } from "@/lib/navigation/sidebar-items"

describe("навигация ЦРП", () => {
  it.each(["/protocols", "/chat?peer=test", "/structure", "/about", "/calendar", "/knowledge/article#section", "/tasks?scope=mine", "/contacts", "/support"])(
    "скрывает ссылку %s из навигации",
    (href) => expect(isVisiblePortalLink(href)).toBe(false),
  )

  it("показывает рабочее место всем ролям и оставляет ссылки на смежные страницы", async () => {
    const items = await resolveSidebarItems()
    const workspace = items.find((item) => item.href === WORKSPACE_PATH)
    expect(workspace).toMatchObject({ label: "Цифровое рабочее пространство", keywords: ["ЦРП"] })
    expect(workspace?.roles).toBeUndefined()
    expect(items.some((item) => item.href === "/shop-remarks")).toBe(false)
    expect(items.every((item) => isVisiblePortalLink(item.href))).toBe(true)
    expect(isVisiblePortalLink("/admin/knowledge")).toBe(true)
    expect(isVisiblePortalLink("/profile/feedback")).toBe(true)
  })
})
