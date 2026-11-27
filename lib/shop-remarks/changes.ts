import type { shopRemarks } from "@/lib/db/schema"
import { assertShopRemarkReceiptTime, ShopRemarkError, type shopRemarkMoscowNow } from "@/lib/shop-remarks/policy"
import type { ShopRemarkActionInput } from "@/lib/validators/shop-remarks"
import type { ShopRemarkEventDetails, ShopRemarkEventKind } from "@/types/shop-remarks"

interface ShopRemarkChange {
  values: Partial<typeof shopRemarks.$inferInsert>
  kind: ShopRemarkEventKind
  details?: ShopRemarkEventDetails
}

function checkPlannedDate(plannedDate: string, receivedDate: string): void {
  if (plannedDate < receivedDate) {
    throw new ShopRemarkError("Плановая дата должна быть не раньше даты поступления", 400, "plannedDate")
  }
}

function checkRecordedDate(date: string, receivedDate: string, today: string, field: "actualDate" | "handoffDate") {
  if (date < receivedDate || date > today) {
    throw new ShopRemarkError("Укажите дату от поступления замечания до сегодняшнего дня", 400, field)
  }
}

export function shopRemarkChange(
  remark: Pick<typeof shopRemarks.$inferSelect,
    "status" | "receivedDate" | "receivedTime" | "assigneeId" | "assigneeName" | "plannedDate" | "handoffDate" | "noticeNumber">,
  input: ShopRemarkActionInput,
  now: ReturnType<typeof shopRemarkMoscowNow>,
  assigneeName?: string,
): ShopRemarkChange {
  switch (input.action) {
    case "edit": {
      const { article, launch, reporter, category, description, receivedDate, receivedTime } = input
      const effectiveTime = receivedTime === undefined ? remark.receivedTime?.slice(0, 5) : receivedTime
      assertShopRemarkReceiptTime(receivedDate, effectiveTime, now)
      if (remark.handoffDate && receivedDate > remark.handoffDate) {
        throw new ShopRemarkError("Дата поступления должна быть не позже даты передачи", 400, "receivedDate")
      }
      return { kind: "edit", values: { article, launch, reporter, category, description, receivedDate, receivedTime } }
    }
    case "assign": {
      const { assigneeId, plannedDate, decision, reason } = input
      if (!assigneeName) throw new ShopRemarkError("Выберите исполнителя с доступом к замечаниям цеха", 400, "assigneeId")
      if (assigneeId === remark.assigneeId) throw new ShopRemarkError("Выберите другого исполнителя", 400, "assigneeId")
      checkPlannedDate(plannedDate, remark.receivedDate)
      if (remark.plannedDate && remark.plannedDate !== plannedDate && !reason) {
        throw new ShopRemarkError("Укажите причину изменения срока", 400, "reason")
      }
      return {
        kind: remark.status === "new" ? "assign" : "reassign",
        values: { status: "assigned", assigneeId, assigneeName, plannedDate, decision },
        details: {
          assignee: assigneeName, previousAssignee: remark.assigneeName,
          plannedDate, previousPlannedDate: remark.plannedDate, ...(reason ? { reason } : {}),
        },
      }
    }
    case "change_due": {
      const { plannedDate, reason } = input
      checkPlannedDate(plannedDate, remark.receivedDate)
      if (plannedDate === remark.plannedDate) {
        throw new ShopRemarkError("Укажите новый срок", 400, "plannedDate")
      }
      return {
        kind: "change_due", values: { plannedDate },
        details: { plannedDate, previousPlannedDate: remark.plannedDate, reason },
      }
    }
    case "start":
      return { kind: "start", values: { status: "in_progress" } }
    case "resolve": {
      const { actualDate, resolution } = input
      checkRecordedDate(actualDate, remark.receivedDate, now.date, "actualDate")
      return { kind: "resolve", values: { status: "resolved", actualDate, resolution }, details: { actualDate } }
    }
    case "reject":
      return {
        kind: "reject", values: { status: "rejected", rejectionReason: input.reason }, details: { reason: input.reason },
      }
    case "handoff": {
      const { handoffDate, noticeNumber } = input
      checkRecordedDate(handoffDate, remark.receivedDate, now.date, "handoffDate")
      return {
        kind: "handoff", values: { handoffDate, noticeNumber },
        details: { handoffDate, noticeNumber, previousHandoffDate: remark.handoffDate, previousNoticeNumber: remark.noticeNumber },
      }
    }
  }
}
