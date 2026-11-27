export const WORKSPACE_PATH = "/workspace"
export const WORKSPACE_LABEL = "Цифровое рабочее пространство"
export const WORKSPACE_SHORT_LABEL = "ЦРП"

const hiddenSectionPaths = ["/protocols", "/chat", "/structure", "/about", "/calendar", "/knowledge", "/tasks", "/contacts", "/support"]

export function isVisiblePortalLink(href: string): boolean {
  const [pathname] = href.split(/[?#]/, 1)
  return !hiddenSectionPaths.some((section) => pathname === section || pathname.startsWith(`${section}/`))
}
