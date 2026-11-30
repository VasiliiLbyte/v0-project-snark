import { formatShopRemarkDate, formatShopRemarkEventDate } from "@/lib/shop-remarks/ui"
import { SHOP_REMARK_RESULT_FILE_FORMATS, type ShopRemarkEventKind, type ShopRemarkHistoryItem } from "@/types/shop-remarks"

const eventLabels: Record<ShopRemarkEventKind, string> = {
  create: "Зарегистрировано",
  edit: "Исправлены данные замечания",
  assign: "Назначен исполнитель",
  reassign: "Сменился исполнитель",
  change_due: "Изменён срок",
  start: "Принято в работу",
  resolve: "Отработано",
  reject: "Отклонено",
  handoff: "Зафиксирована передача в ОГТ–ОГК",
}

function eventDetails({ details }: ShopRemarkHistoryItem): string[] {
  if (!details) return []
  const lines = []
  if (details.assignee) {
    lines.push(details.previousAssignee ? `${details.previousAssignee} → ${details.assignee}` : details.assignee)
  }
  if (details.assigneeDepartment) {
    const previous = details.previousAssigneeDepartment
    lines.push(previous && previous !== details.assigneeDepartment
      ? `Подразделение ${previous} → ${details.assigneeDepartment}`
      : `Подразделение ${details.assigneeDepartment}`)
  }
  if (details.plannedDate && details.plannedDate !== details.previousPlannedDate) {
    const date = formatShopRemarkDate(details.plannedDate)
    lines.push(details.previousPlannedDate ? `Срок ${formatShopRemarkDate(details.previousPlannedDate)} → ${date}` : `Срок ${date}`)
  }
  if (details.actualDate) lines.push(`Отработано ${formatShopRemarkDate(details.actualDate)}`)
  for (const file of [...(details.registrationFiles ?? []), ...(details.resultFiles ?? [])]) {
    lines.push(`${SHOP_REMARK_RESULT_FILE_FORMATS[file.kind].label} · ${file.fileName} · ревизия ${file.revision}`)
  }
  if (details.handoffDate) {
    lines.push(`Передано ${formatShopRemarkDate(details.handoffDate)}`)
    if (details.noticeNumber) lines.push(`Извещение № ${details.noticeNumber}`)
    if (details.previousHandoffDate && details.previousHandoffDate !== details.handoffDate) {
      lines.push(`Прежняя дата передачи ${formatShopRemarkDate(details.previousHandoffDate)}`)
    }
    if (details.previousNoticeNumber && details.previousNoticeNumber !== details.noticeNumber) {
      lines.push(`Прежнее извещение № ${details.previousNoticeNumber}`)
    }
  }
  if (details.reason) lines.push(details.reason)
  return lines
}

export function RemarkHistory({ items }: { items: ShopRemarkHistoryItem[] }) {
  return (
    <section className="space-y-3" aria-labelledby="remark-history-heading">
      <h3 id="remark-history-heading" className="text-lg">История</h3>
      <ol className="divide-y rounded-lg border bg-card">
        {items.map((item) => (
          <li key={item.id} className="space-y-2 p-4 text-sm [overflow-wrap:anywhere]">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-semibold">{eventLabels[item.kind]}</p>
              <time dateTime={item.createdAt} className="text-xs text-foreground/70 tabular-nums">{formatShopRemarkEventDate(item.createdAt)}</time>
            </div>
            <p className="text-foreground/75">{item.actorName}</p>
            {eventDetails(item).map((line, index) => <p key={index} className="whitespace-pre-wrap">{line}</p>)}
          </li>
        ))}
      </ol>
    </section>
  )
}
