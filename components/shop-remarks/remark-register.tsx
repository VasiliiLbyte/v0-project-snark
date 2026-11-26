import Link from "next/link"
import { ChevronLeft, ChevronRight, ClipboardList, Search } from "lucide-react"
import { RemarkReceipt } from "@/components/shop-remarks/remark-receipt"
import { RemarkRegisterFilters } from "@/components/shop-remarks/remark-register-filters"
import { RemarkStatus } from "@/components/shop-remarks/remark-status"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatShopRemarkDate, shopRemarksHref } from "@/lib/shop-remarks/ui"
import { cn } from "@/lib/utils"
import type { ShopRemarkListQuery } from "@/lib/validators/shop-remarks"
import { SHOP_REMARK_CATEGORY_LABEL, type ShopRemarkList, type ShopRemarkScope, type ShopRemarkSummary } from "@/types/shop-remarks"

const scopes: { value: ShopRemarkScope; label: string }[] = [
  { value: "open", label: "Открытые" }, { value: "new", label: "К разбору" },
  { value: "in_progress", label: "В работе" }, { value: "overdue", label: "Просрочено" },
  { value: "all", label: "Все" },
]

function RemarkRow({ item, href }: { item: ShopRemarkSummary; href: string }) {
  return (
    <TableRow className="relative hover:bg-accent/5 focus-within:bg-accent/10">
      <TableCell className="pl-4 font-semibold tabular-nums text-secondary">
        <Link href={href} scroll={false} prefetch={false} className="rounded-sm before:absolute before:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
          data-remark-link={item.id} aria-label={`Открыть замечание № ${item.number}`}>
          № {item.number}
        </Link>
      </TableCell>
      <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
        <p className="font-semibold">{item.article}</p>
      </TableCell>
      <TableCell className="whitespace-normal [overflow-wrap:anywhere]"><p className="line-clamp-2">{item.description}</p></TableCell>
      <TableCell className="whitespace-normal text-xs">{SHOP_REMARK_CATEGORY_LABEL[item.category]}</TableCell>
      <TableCell><RemarkReceipt receivedDate={item.receivedDate} receivedTime={item.receivedTime} /></TableCell>
      <TableCell className="whitespace-normal [overflow-wrap:anywhere]">{item.assigneeName ?? "—"}</TableCell>
      <TableCell className={cn("tabular-nums", item.isOverdue && "font-semibold")}>{formatShopRemarkDate(item.plannedDate)}</TableCell>
      <TableCell className="tabular-nums">{formatShopRemarkDate(item.actualDate)}</TableCell>
      <TableCell className="pr-4"><RemarkStatus remark={item} /></TableCell>
    </TableRow>
  )
}

function RemarkTile({ item, href }: { item: ShopRemarkSummary; href: string }) {
  return (
    <Link href={href} prefetch={false} scroll={false} data-remark-link={item.id}
      className="block rounded-lg border bg-card p-4 hover:border-ring focus-visible:outline-2 focus-visible:outline-ring"
      aria-label={`Открыть замечание № ${item.number}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-secondary tabular-nums">№ {item.number}</span>
        <RemarkStatus remark={item} />
      </div>
      <p className="mt-2 font-semibold [overflow-wrap:anywhere]">{item.article}</p>
      <p className="mt-2 line-clamp-2 text-sm [overflow-wrap:anywhere]">{item.description}</p>
      <p className="mt-2 text-xs">{SHOP_REMARK_CATEGORY_LABEL[item.category]}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t pt-3 text-xs">
        <div><dt className="text-foreground/75">Поступило</dt><dd><RemarkReceipt receivedDate={item.receivedDate} receivedTime={item.receivedTime} /></dd></div>
        <div><dt className="text-foreground/75">Исполнитель</dt><dd className="[overflow-wrap:anywhere]">{item.assigneeName ?? "—"}</dd></div>
        <div><dt className="text-foreground/75">План</dt><dd>{formatShopRemarkDate(item.plannedDate)}</dd></div>
        <div><dt className="text-foreground/75">Факт</dt><dd>{formatShopRemarkDate(item.actualDate)}</dd></div>
      </dl>
    </Link>
  )
}

export function RemarkRegister({ list, query, queryError }: {
  list: ShopRemarkList; query: ShopRemarkListQuery; queryError?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize))
  const filtered = query.scope !== "open" || !!(query.q || query.category || query.assigneeId || query.from || query.to)
  const EmptyIcon = filtered ? Search : ClipboardList

  return (
    <section aria-label="Реестр замечаний" className="space-y-4">
      <div className="space-y-4 rounded-lg border bg-card p-4 sm:p-5">
        <RemarkRegisterFilters key={shopRemarksHref(query)} query={query} technologists={list.technologists} />
        {queryError && <p role="alert" className="text-sm font-medium">{queryError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <nav aria-label="Статус замечаний" className="flex flex-wrap gap-1.5">
            {scopes.map(({ value, label }) => (
              <Button key={value} asChild size="sm" variant={query.scope === value ? "secondary" : "ghost"}>
                <Link href={shopRemarksHref({ ...query, scope: value, page: 1 })} scroll={false}
                  aria-current={query.scope === value ? "page" : undefined}>{label}</Link>
              </Button>
            ))}
          </nav>
          <p className="text-sm text-foreground/75 tabular-nums">Найдено <strong className="text-foreground">{list.total}</strong></p>
        </div>
      </div>

      {list.items.length ? (
        <>
          <div className="hidden overflow-hidden rounded-lg border bg-card xl:block">
            <Table className="min-w-[955px] table-fixed">
              <TableHeader className="bg-muted/60">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[6%] pl-4">Номер</TableHead>
                  <TableHead className="w-[15%]">Артикул / объект</TableHead>
                  <TableHead className="w-[20%]">Замечание</TableHead>
                  <TableHead className="w-[11%]">Тип</TableHead>
                  <TableHead className="w-[9%]">Поступило</TableHead>
                  <TableHead className="w-[10%]">Исполнитель</TableHead>
                  <TableHead className="w-[8%]">План</TableHead>
                  <TableHead className="w-[8%]">Факт</TableHead>
                  <TableHead className="w-[13%] pr-4">Статус</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{list.items.map((item) => <RemarkRow key={item.id} item={item} href={shopRemarksHref(query, item.id)} />)}</TableBody>
            </Table>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
            {list.items.map((item) => <RemarkTile key={item.id} item={item} href={shopRemarksHref(query, item.id)} />)}
          </div>
        </>
      ) : (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-lg border bg-card p-6 text-center">
          <EmptyIcon aria-hidden="true" className="size-8 text-secondary" />
          <h2 className="text-lg">{filtered ? "По этим условиям ничего не найдено" : "Открытых замечаний пока нет"}</h2>
          <p className="text-sm text-foreground/75">{filtered ? "Измените параметры поиска или сбросьте фильтры." : "Здесь появятся записи, которые нужно разобрать или отработать."}</p>
          {filtered && <Button asChild variant="outline"><Link href={shopRemarksHref({})} scroll={false}>Сбросить фильтры</Link></Button>}
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Страницы реестра" className="flex items-center justify-end gap-3">
          {list.page > 1 && <Button asChild size="icon" variant="outline">
            <Link href={shopRemarksHref({ ...query, page: list.page - 1 })} aria-label="Предыдущая страница"><ChevronLeft /></Link>
          </Button>}
          <p className="text-sm tabular-nums">{list.page} из {totalPages}</p>
          {list.page < totalPages && <Button asChild size="icon" variant="outline">
            <Link href={shopRemarksHref({ ...query, page: list.page + 1 })} aria-label="Следующая страница"><ChevronRight /></Link>
          </Button>}
        </nav>
      )}
    </section>
  )
}
