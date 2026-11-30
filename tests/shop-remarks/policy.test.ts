import { describe, expect, it } from "vitest"
import { shopRemarkChange } from "@/lib/shop-remarks/changes"
import { assertShopRemarkReceiptTime, isShopRemarkOverdue, shopRemarkActions, shopRemarkMoscowNow, shopRemarkToday } from "@/lib/shop-remarks/policy"
import { createShopRemarkSchema, shopRemarkListQuerySchema } from "@/lib/validators/shop-remarks"

const remark = {
  status: "in_progress" as const,
  receivedDate: "2026-11-20",
  receivedTime: null,
  registeredById: "master",
  assigneeId: "tech-1",
  assigneeName: "Первый технолог",
  assigneeDepartmentName: "Цех",
  plannedDate: "2026-11-25",
  handoffDate: null,
  noticeNumber: null,
}

const now = { date: "2026-11-26", time: "15:20" }

describe("пилот замечаний цеха", () => {
  it("считает просрочку после полуночи по Москве только для открытых записей со сроком", () => {
    const today = shopRemarkToday(new Date("2026-11-25T21:01:00Z"))
    expect(today).toBe("2026-11-26")
    expect(isShopRemarkOverdue("assigned", "2026-11-25", today)).toBe(true)
    expect(isShopRemarkOverdue("in_progress", today, today)).toBe(false)
    expect(isShopRemarkOverdue("new", null, today)).toBe(false)
    expect(isShopRemarkOverdue("resolved", "2026-11-25", today)).toBe(false)
    expect(isShopRemarkOverdue("rejected", "2026-11-25", today)).toBe(false)
  })

  it("использует московскую дату и 24-часовой формат и проверяет будущее время поступления", () => {
    expect(shopRemarkMoscowNow(new Date("2026-11-25T20:59:00Z"))).toEqual({ date: "2026-11-25", time: "23:59" })
    expect(shopRemarkMoscowNow(new Date("2026-11-25T21:01:00Z"))).toEqual({ date: "2026-11-26", time: "00:01" })
    expect(shopRemarkMoscowNow(new Date("2026-11-26T19:15:00Z"))).toEqual({ date: "2026-11-26", time: "22:15" })
    expect(() => assertShopRemarkReceiptTime(now.date, "15:21", now)).toThrow("Время поступления")
    expect(() => assertShopRemarkReceiptTime("2026-11-25", "23:59", now)).not.toThrow()
    expect(() => assertShopRemarkReceiptTime(now.date, null, now)).not.toThrow()
  })

  it("выдаёт мастеру исправление своей новой записи, а текущему технологу — отработку", () => {
    expect(shopRemarkActions({ id: "master", roles: ["master"] }, { ...remark, status: "new" })).toEqual(["edit"])
    expect(shopRemarkActions({ id: "master-2", roles: ["master"] }, { ...remark, status: "new" })).toEqual([])
    expect(shopRemarkActions({ id: "tech-2", roles: ["technologist"] }, remark)).toEqual([])
    expect(shopRemarkActions({ id: "tech-1", roles: ["technologist"] }, remark)).toEqual(["resolve"])
    expect(shopRemarkActions({ id: "coord", roles: ["coordinator"] }, { ...remark, status: "resolved" })).toEqual(["handoff"])
  })

  it("возвращает замечание в назначенные при смене технолога и фиксирует прежний срок", () => {
    const input = { action: "assign" as const, version: 3, assigneeId: "tech-2", plannedDate: "2026-11-26", decision: null, reason: null }
    const assignee = { name: "Второй технолог", departmentId: "technology", departmentName: "ОГТ" }
    expect(() => shopRemarkChange(remark, input, now, assignee)).toThrow("Укажите причину изменения срока")
    expect(() => shopRemarkChange(remark, { ...input, assigneeDepartmentId: null }, now, assignee)).toThrow("выбранному подразделению")
    expect(shopRemarkChange(remark, { ...input, reason: "Нужен другой инструмент" }, now, assignee)).toMatchObject({
      kind: "reassign", values: { status: "assigned", assigneeId: "tech-2", assigneeDepartmentId: "technology", assigneeDepartmentName: "ОГТ" },
      details: {
        previousAssignee: "Первый технолог", previousAssigneeDepartment: "Цех", assigneeDepartment: "ОГТ",
        previousPlannedDate: "2026-11-25", plannedDate: "2026-11-26",
      },
    })
  })

  it("разрешает исправить время поступления, сохраняя дату регистрации", () => {
    const input = {
      action: "edit" as const, version: 1, article: "Корпус", category: "cost_reduction" as const,
      reporter: null, description: "Уточнить расход", receivedTime: "14:30",
    }
    expect(() => shopRemarkChange(remark, { ...input, receivedDate: now.date }, now)).toThrow("Дата поступления")
    const change = shopRemarkChange(remark, { ...input, receivedDate: remark.receivedDate }, now)
    expect(change.values).toMatchObject({ receivedTime: "14:30", category: "cost_reduction" })
    expect(change.values).not.toHaveProperty("receivedDate")
  })

  it("валидирует дату отработки и хранит передачу отдельно от статуса", () => {
    const input = { action: "resolve" as const, version: 4, actualDate: "2026-11-27", resolution: "Исправили маршрут" }
    expect(() => shopRemarkChange(remark, input, now)).toThrow("Укажите дату от поступления")
    expect(shopRemarkChange(remark, { ...input, actualDate: "2026-11-25" }, now).values.status).toBe("resolved")
    expect(shopRemarkChange(remark, { action: "handoff", version: 4, handoffDate: "2026-11-26", noticeNumber: "И-26" }, now).values)
      .toEqual({ handoffDate: "2026-11-26", noticeNumber: "И-26" })
  })

  it("проверяет обязательные поля и границы периода", () => {
    const input = {
      article: "  Корпус  ", description: "  Проверить маркировку  ", launch: "", category: "printing",
      receivedDate: "2026-11-26", requestId: "b1021e9f-ce55-477a-a573-938dd37927cc",
    }
    expect(createShopRemarkSchema.parse(input)).toMatchObject({ article: "Корпус", launch: null, reporter: null })
    expect(createShopRemarkSchema.safeParse({ ...input, category: "" }).success).toBe(false)
    expect(createShopRemarkSchema.safeParse({ ...input, receivedDate: "2026-02-30" }).success).toBe(false)
    expect(createShopRemarkSchema.safeParse({ ...input, receivedTime: "21:35" }).success).toBe(true)
    expect(createShopRemarkSchema.safeParse({ ...input, receivedTime: "24:00" }).success).toBe(false)
    expect(createShopRemarkSchema.safeParse({ ...input, receivedTime: "9:05" }).success).toBe(false)
    expect(shopRemarkListQuerySchema.safeParse({ from: "2026-11-26", to: "2026-11-25" }).success).toBe(false)
  })
})
