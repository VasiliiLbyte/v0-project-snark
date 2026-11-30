"use client"

import { useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { RemarkActionForm } from "@/components/shop-remarks/remark-action-form"
import { RemarkFileList } from "@/components/shop-remarks/remark-file-list"
import { RemarkHistory } from "@/components/shop-remarks/remark-history"
import { RemarkReceipt } from "@/components/shop-remarks/remark-receipt"
import { RemarkStatus } from "@/components/shop-remarks/remark-status"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { toast } from "@/hooks/use-toast"
import { formatShopRemarkDate } from "@/lib/shop-remarks/ui"
import { SHOP_REMARK_CATEGORY_LABEL, type ShopRemarkAction, type ShopRemarkDepartment, type ShopRemarkDetail, type ShopRemarkTechnologist } from "@/types/shop-remarks"

const actions: Record<ShopRemarkAction, string> = {
  edit: "Исправить замечание",
  assign: "Назначить исполнителя",
  change_due: "Изменить срок",
  start: "Взять в работу",
  resolve: "Завершить отработку",
  reject: "Отклонить",
  handoff: "Отметить передачу",
}

function actionLabel(action: ShopRemarkAction, remark: ShopRemarkDetail): string {
  if (action === "assign" && remark.status !== "new") return "Переназначить исполнителя"
  if (action === "handoff" && remark.handoffDate) return "Уточнить передачу"
  return actions[action]
}

function Datum({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0 space-y-1">
    <dt className="text-xs font-medium text-foreground/70">{label}</dt>
    <dd className="text-sm [overflow-wrap:anywhere]">{children || "—"}</dd>
  </div>
}

function RemarkDetails({ item }: { item: ShopRemarkDetail }) {
  return (
    <>
      <section className="space-y-3" aria-labelledby="remark-about-heading">
        <h3 id="remark-about-heading" className="text-lg">Замечание</h3>
        <div className="space-y-4 rounded-lg border bg-card p-4">
          <p className="text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{item.description}</p>
          <dl className="grid grid-cols-2 gap-4 border-t pt-4 sm:grid-cols-3">
            <Datum label="Участок">{item.departmentName}</Datum>
            <Datum label="Тип">{SHOP_REMARK_CATEGORY_LABEL[item.category]}</Datum>
            <Datum label="Зарегистрировал">{item.registeredByName}</Datum>
            <Datum label="Кто сообщил">{item.reporter}</Datum>
            <Datum label="Поступило"><RemarkReceipt receivedDate={item.receivedDate} receivedTime={item.receivedTime} /></Datum>
          </dl>
        </div>
        <RemarkFileList remarkId={item.id} files={item.registrationFiles} title="Исходные файлы" />
      </section>

      <section className="space-y-3" aria-labelledby="remark-work-heading">
        <h3 id="remark-work-heading" className="text-lg">Решение и отработка</h3>
        <dl className="grid grid-cols-2 gap-4 rounded-lg border bg-card p-4">
          <Datum label="Исполнитель">{item.assigneeName}</Datum>
          <Datum label="Подразделение назначения">{item.assigneeDepartmentName}</Datum>
          <Datum label="Плановая дата">{formatShopRemarkDate(item.plannedDate)}</Datum>
          <Datum label="Фактическая дата">{formatShopRemarkDate(item.actualDate)}</Datum>
          <div className="col-span-2"><Datum label="Решение координатора">
            <span className="whitespace-pre-wrap">{item.decision ?? "—"}</span>
          </Datum></div>
          {item.resolution && <div className="col-span-2"><Datum label="Что сделано"><span className="whitespace-pre-wrap">{item.resolution}</span></Datum></div>}
          {item.rejectionReason && <div className="col-span-2"><Datum label="Причина отклонения"><span className="whitespace-pre-wrap">{item.rejectionReason}</span></Datum></div>}
        </dl>
        <RemarkFileList remarkId={item.id} files={item.resultFiles} title="Файлы результата" />
      </section>

      <section className="space-y-3" aria-labelledby="remark-handoff-heading">
        <h3 id="remark-handoff-heading" className="text-lg">Передача в ОГТ–ОГК</h3>
        {item.handoffDate ? (
          <dl className="grid grid-cols-2 gap-4 rounded-lg border bg-card p-4">
            <Datum label="Дата передачи">{formatShopRemarkDate(item.handoffDate)}</Datum>
            <Datum label="Номер извещения">{item.noticeNumber}</Datum>
          </dl>
        ) : <p className="rounded-lg border bg-card p-4 text-sm text-foreground/75">Передача пока не отмечена.</p>}
      </section>
    </>
  )
}

export function RemarkDetailPanel({ opened, item, registerHref, today, technologists, departments }: {
  opened: boolean; item: ShopRemarkDetail | null; registerHref: string; today: string;
  technologists: ShopRemarkTechnologist[]; departments: ShopRemarkDepartment[];
}) {
  const router = useRouter()
  const [action, setAction] = useState<ShopRemarkAction | null>(null)
  const [refreshing, startTransition] = useTransition()
  const activeAction = action && item?.actions.includes(action) ? action : null

  function closePanel() {
    setAction(null)
    router.replace(registerHref, { scroll: false })
  }

  function refresh() {
    startTransition(() => router.refresh())
  }

  function onSaved() {
    setAction(null)
    toast({ title: "Замечание обновлено" })
    refresh()
  }

  return (
    <Sheet open={opened} onOpenChange={(open) => { if (!open) closePanel() }}>
      <SheetContent closeLabel="Закрыть замечание"
        className="w-full gap-0 data-[state=open]:duration-200 data-[state=closed]:duration-150 sm:max-w-xl xl:max-w-2xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const link = item && Array.from(document.querySelectorAll<HTMLElement>(`[data-remark-link="${item.id}"]`))
            .find((element) => element.offsetWidth > 0)
          ;(link || document.getElementById("shop-remarks-heading"))?.focus()
        }}>
        <SheetHeader className="gap-2 border-b px-4 py-4 pr-12 sm:px-6 sm:pr-12">
          <SheetTitle className="text-xl">{item ? `Замечание № ${item.number}` : "Замечание недоступно"}</SheetTitle>
          <SheetDescription className="text-foreground/80 [overflow-wrap:anywhere]">
            {item ? item.article : "Запись отсутствует или у вас нет доступа к ней."}
          </SheetDescription>
          {item && <RemarkStatus remark={item} />}
        </SheetHeader>

        {item ? <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6" aria-busy={refreshing}>
          {item.actions.length > 0 && <section aria-label="Действия с замечанием" className="space-y-3">
            {activeAction ? <div className="space-y-3 rounded-lg border bg-muted/65 p-4">
              <h3 className="text-lg">{actionLabel(activeAction, item)}</h3>
              <RemarkActionForm key={activeAction} action={activeAction} remark={item} today={today}
                technologists={technologists} departments={departments} refreshing={refreshing} onRefresh={refresh} onSaved={onSaved} onCancel={() => setAction(null)} />
            </div> : <div className="flex flex-wrap gap-2">
              {item.actions.map((available) => available === "start" ? (
                <RemarkActionForm key={available} action={available} remark={item} today={today} technologists={technologists} departments={departments}
                  refreshing={refreshing} onRefresh={refresh} onSaved={onSaved} />
              ) : <Button key={available} type="button" disabled={refreshing}
                variant={available === "assign" || available === "resolve" ? "default" : "outline"}
                onClick={() => setAction(available)}>{actionLabel(available, item)}</Button>)}
            </div>}
          </section>}
          <RemarkDetails item={item} />
          <RemarkHistory items={item.history} />
        </div> : <div className="p-4 sm:p-6">
          <Button type="button" variant="outline" onClick={closePanel}><ArrowLeft />К реестру</Button>
        </div>}
      </SheetContent>
    </Sheet>
  )
}
