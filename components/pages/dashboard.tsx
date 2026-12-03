import { DashboardClock } from "@/components/dashboard-clock"
import Link from "next/link"
import { ArrowRight, Pin } from "lucide-react"
import { EmployeeAvatar } from "@/components/employees/employee-avatar"
import { FeedbackPreview } from "@/components/feedback/feedback-preview"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { WorkspaceActiveCount } from "@/components/workspace/workspace-active-count"
import { WORKSPACE_LABEL, WORKSPACE_PATH } from "@/lib/navigation/sections"
import { employeeStatusDotColor, employeeStatusLabel } from "@/lib/portal-data/presence-ui"
import type { WorkspaceTool } from "@/lib/workspace/catalog"
import type { FeedbackPreviewItem } from "@/types/feedback"
import type { Employee, NewsListItem } from "@/types/portal"

type Colleague = Pick<Employee, "userId" | "name" | "department" | "avatar" | "avatarUrl" | "status">
type RecentNews = Pick<NewsListItem, "id" | "title" | "isPinned" | "publishedAt" | "createdAt">

const newsDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric",
})

export function Dashboard({ news, colleagues, tools, activeFeedback }: {
  news: RecentNews[]
  colleagues: Colleague[]
  tools: WorkspaceTool[]
  activeFeedback: FeedbackPreviewItem[] | null
}) {
  return (
    <div className="mx-auto w-full max-w-[96rem] space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl leading-tight text-primary sm:text-4xl">Главная</h1>
        <DashboardClock />
      </div>

      <div className="grid items-start gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <h2 id="dashboard-workspace" className="text-xl lg:col-span-2">
          <Link href={WORKSPACE_PATH} className="inline-flex items-center gap-2 rounded-sm hover:text-secondary focus-visible:outline-2 focus-visible:outline-ring">
            {WORKSPACE_LABEL}<ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </h2>

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="dashboard-workspace">
            {tools.length > 0 ? (
              <ul aria-label="Рабочие инструменты" className="grid gap-3">
                {tools.map((tool) => {
                  const content = (
                    <>
                      <span className="font-semibold text-primary">{tool.title}</span>
                      {" "}
                      <WorkspaceActiveCount count={tool.activeCount} />
                    </>
                  )
                  const layout = "flex h-full flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
                  return (
                    <li key={tool.href}>
                      {tool.activeCount === null ? <div className={layout}>{content}</div> : (
                        <Link href={tool.href} className={`${layout} hover:border-ring focus-visible:outline-2 focus-visible:outline-ring`}>
                          {content}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : <p className="rounded-lg border bg-card p-4 text-sm text-foreground/75">Инструменты пока не назначены.</p>}
          </section>

          {activeFeedback && <FeedbackPreview items={activeFeedback} />}

          <section aria-labelledby="dashboard-news">
            <Card className="gap-0 overflow-hidden py-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-4 sm:px-5">
                <h2 id="dashboard-news" className="text-xl">Последние новости</h2>
                <Button asChild variant="ghost" size="sm"><Link href="/news">Все новости<ArrowRight aria-hidden="true" /></Link></Button>
              </div>
              {news.length > 0 ? (
                <ul className="divide-y">
                  {news.map((item) => {
                    const date = item.publishedAt ?? item.createdAt
                    return (
                      <li key={item.id}>
                        <Link href={`/news/${item.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5">
                          <span className="flex min-w-0 flex-1 items-start gap-2 font-medium [overflow-wrap:anywhere]">
                            {item.isPinned && <Pin className="mt-0.5 size-4 shrink-0 text-secondary" role="img" aria-label="Закреплено" />}
                            {item.title}
                          </span>
                          {" "}
                          <time dateTime={date} className="shrink-0 text-xs text-foreground/75 tabular-nums">{newsDateFormatter.format(new Date(date))}</time>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : <p className="px-4 py-5 text-sm text-foreground/75 sm:px-5">Новостей пока нет.</p>}
            </Card>
          </section>
        </div>

        <section aria-labelledby="dashboard-colleagues" className="mt-3 lg:mt-0">
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-4 sm:px-5">
              <h2 id="dashboard-colleagues" className="text-xl">Коллеги</h2>
              <Button asChild variant="outline" size="sm"><Link href="/contacts">Справочник<ArrowRight aria-hidden="true" /></Link></Button>
            </div>
            {colleagues.length > 0 ? (
              <ul className="divide-y">
                {colleagues.map((colleague) => (
                  <li key={colleague.userId}>
                    <Link href={`/contacts/${colleague.userId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5">
                      <EmployeeAvatar name={colleague.name} initials={colleague.avatar} avatarUrl={colleague.avatarUrl} className="size-9 shrink-0 text-xs" />
                      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          <span className="block text-sm font-medium">{colleague.name}</span>
                          <span className="block text-xs text-foreground/75">{colleague.department}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-foreground/75">
                          <span aria-hidden="true" className={`size-2 rounded-full ${employeeStatusDotColor(colleague.status)}`} />
                          {employeeStatusLabel(colleague.status)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-4 py-5 text-sm text-foreground/75 sm:px-5">Коллег пока нет в справочнике.</p>}
          </Card>
        </section>
      </div>
    </div>
  )
}
