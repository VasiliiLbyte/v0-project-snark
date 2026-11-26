import {
  SHOP_REMARK_OPEN_STATUSES,
  type ShopRemarkAction,
  type ShopRemarkRole,
  type ShopRemarkStatus,
} from "@/types/shop-remarks"

export class ShopRemarkError extends Error {
  constructor(message: string, readonly status: number, readonly field?: string) {
    super(message)
  }
}

const moscowDateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
})

export function shopRemarkMoscowNow(now = new Date()) {
  const parts = Object.fromEntries(moscowDateTime.formatToParts(now).map(({ type, value }) => [type, value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

export function shopRemarkToday(now = new Date()): string {
  return shopRemarkMoscowNow(now).date
}

export function isShopRemarkOpen(status: ShopRemarkStatus): boolean {
  return SHOP_REMARK_OPEN_STATUSES.some((openStatus) => status === openStatus)
}

export function isShopRemarkOverdue(status: ShopRemarkStatus, plannedDate: string | null, today: string): boolean {
  return isShopRemarkOpen(status) && plannedDate !== null && plannedDate < today
}

export function canSeeShopRemarkRegister(roles: readonly ShopRemarkRole[]): boolean {
  return roles.includes("master") || roles.includes("coordinator")
}

export function assertShopRemarkCanRegister(roles: readonly ShopRemarkRole[]): void {
  if (!roles.includes("master")) throw new ShopRemarkError("Регистрировать замечания может мастер участка", 403)
}

export function shopRemarkActions(
  actor: { id: string; roles: readonly ShopRemarkRole[] },
  remark: { status: ShopRemarkStatus; registeredById: string | null; assigneeId: string | null },
): ShopRemarkAction[] {
  const actions: ShopRemarkAction[] = []
  if (actor.roles.includes("master") && remark.registeredById === actor.id && remark.status === "new") {
    actions.push("edit")
  }
  if (actor.roles.includes("coordinator")) {
    if (isShopRemarkOpen(remark.status)) {
      actions.push("assign")
      if (remark.status !== "new") actions.push("change_due")
      actions.push("reject")
    }
    actions.push("handoff")
  }
  if (actor.roles.includes("technologist") && remark.assigneeId === actor.id) {
    if (remark.status === "assigned") actions.push("start")
    if (remark.status === "in_progress") actions.push("resolve")
  }
  return actions
}

export function assertShopRemarkReceiptTime(
  receivedDate: string, receivedTime: string | null | undefined, now: ReturnType<typeof shopRemarkMoscowNow>,
): void {
  if (receivedDate > now.date) {
    throw new ShopRemarkError("Дата поступления не может быть в будущем", 400, "receivedDate")
  }
  if (receivedDate === now.date && receivedTime && receivedTime > now.time) {
    throw new ShopRemarkError("Время поступления не может быть позже текущего времени по Москве", 400, "receivedTime")
  }
}
