import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import type { loadFeedbackList } from "@/lib/feedback/page-data"
import { feedbackKindLabels, feedbackStatusLabels } from "@/types/feedback"

const dateFormat = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow" })

export function feedbackDate(date: Date) {
  return dateFormat.format(date)
}

export function feedbackPerson({ firstName, lastName }: { firstName: string | null; lastName: string | null }) {
  return [lastName, firstName].filter(Boolean).join(" ") || "Удалённая учётная запись"
}

export function FeedbackList({ items, query, hasNext, admin }: Awaited<ReturnType<typeof loadFeedbackList>> & { admin: boolean }) {
  const pathname = admin ? "/admin/feedback" : "/profile/feedback"

  function pageLink(page: number) {
    const params = new URLSearchParams({ page: String(page) })
    if (query.kind) params.set("kind", query.kind)
    if (query.status) params.set("status", query.status)
    return `${pathname}?${params}`
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-bold text-primary">{admin ? "Замечания и предложения" : "Мои обращения"}</h1>
      {admin && (
        <form action={pathname} method="get" className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="feedback-filter-kind">Тип обращения</Label>
            <select id="feedback-filter-kind" className="h-9 rounded-md border bg-background px-2" name="kind" defaultValue={query.kind ?? ""}>
              <option value="">Все типы</option>
              {Object.entries(feedbackKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="feedback-filter-status">Статус</Label>
            <select id="feedback-filter-status" className="h-9 rounded-md border bg-background px-2" name="status" defaultValue={query.status ?? ""}>
              <option value="">Все статусы</option>
              {Object.entries(feedbackStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <Button type="submit" variant="outline">Применить</Button>
          {(query.kind || query.status) && <Button asChild variant="ghost"><Link href={pathname}>Сбросить</Link></Button>}
        </form>
      )}
      {items.length ? (
        <ul aria-label={admin ? "Реестр обращений" : "Мои обращения"} className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`${pathname}/${item.id}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                <Card className="gap-2 p-4 hover:border-ring">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                    <span className="font-semibold">№ {item.number}</span>
                    <span>{feedbackKindLabels[item.kind]}</span>
                    <Badge variant="outline">{feedbackStatusLabels[item.status]}</Badge>
                    <time dateTime={item.createdAt.toISOString()} className="text-muted-foreground">{feedbackDate(item.createdAt)}</time>
                    {admin && <span className="wrap-anywhere text-muted-foreground">{feedbackPerson(item)}</span>}
                  </div>
                  <p className="line-clamp-2 wrap-anywhere">{item.description}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Card className="p-5 text-muted-foreground">Здесь пока нет обращений.</Card>}
      {(query.page > 1 || hasNext) && (
        <nav aria-label="Страницы реестра" className="flex items-center gap-3">
          {query.page > 1 && <Button asChild variant="outline"><Link href={pageLink(query.page - 1)}>Назад</Link></Button>}
          <span className="text-sm">Страница {query.page}</span>
          {hasNext && <Button asChild variant="outline"><Link href={pageLink(query.page + 1)}>Далее</Link></Button>}
        </nav>
      )}
    </div>
  )
}
