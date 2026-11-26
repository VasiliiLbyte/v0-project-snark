"use client"

import { useState, useTransition, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Search, SlidersHorizontal } from "lucide-react"
import { RemarkCategoryField, RemarkDateField } from "@/components/shop-remarks/remark-fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { remarkFormValue, shopRemarksHref } from "@/lib/shop-remarks/ui"
import type { ShopRemarkListQuery } from "@/lib/validators/shop-remarks"
import type { ShopRemarkTechnologist } from "@/types/shop-remarks"

export function RemarkRegisterFilters({ query, technologists }: {
  query: ShopRemarkListQuery; technologists: ShopRemarkTechnologist[];
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const hasFilters = !!(query.category || query.assigneeId || query.from || query.to)

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const [q, category, assigneeId, from, to] = ["q", "category", "assigneeId", "from", "to"].map((field) => remarkFormValue(form, field))
    if (from && to && from > to) {
      setError("Конец периода должен быть не раньше начала")
      return
    }
    setError(null)
    startTransition(() => router.push(shopRemarksHref({
      scope: query.scope, q, category: category === "all" ? undefined : category,
      assigneeId: assigneeId === "all" ? undefined : assigneeId, from, to,
    }), { scroll: false }))
  }

  return (
    <form onSubmit={applyFilters} className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-[1_1_15rem]">
          <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Label htmlFor="remark-search" className="sr-only">Поиск замечаний</Label>
          <Input id="remark-search" name="q" type="search" maxLength={200} defaultValue={query.q}
            placeholder="Номер замечания, артикул или описание" className="bg-card pl-9" />
        </div>
        <Button type="submit" variant="outline" disabled={pending}>{pending ? "Загрузка…" : "Найти"}</Button>
        {(hasFilters || query.q) && (
          <Button asChild variant="ghost"><Link href={shopRemarksHref({ scope: query.scope })} scroll={false}>Сбросить</Link></Button>
        )}
      </div>
      <details open={hasFilters || undefined} className="group">
        <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          <SlidersHorizontal aria-hidden="true" className="size-4" /> Фильтры
        </summary>
        <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <RemarkCategoryField id="remark-filter-category" value={query.category} />
          {technologists.length > 0 && (
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="remark-filter-assignee">Исполнитель</Label>
              <Select name="assigneeId" defaultValue={query.assigneeId ?? "all"}>
                <SelectTrigger id="remark-filter-assignee" className="w-full bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Все исполнители</SelectItem>
                  {technologists.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <RemarkDateField id="remark-filter-from" name="from" label="Поступило с" value={query.from} />
          <RemarkDateField id="remark-filter-to" name="to" label="Поступило по" value={query.to} />
        </div>
        <Button type="submit" variant="outline" size="sm" className="mt-3" disabled={pending}>Применить фильтры</Button>
      </details>
      {error && <p role="alert" className="text-sm font-medium text-foreground">{error}</p>}
    </form>
  )
}
