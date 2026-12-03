import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { feedbackDate } from "@/components/feedback/feedback-list"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { feedbackKindLabels, feedbackStatusLabels, type FeedbackPreviewItem } from "@/types/feedback"

export function FeedbackPreview({ items }: { items: FeedbackPreviewItem[] }) {
  return (
    <section aria-labelledby="dashboard-feedback">
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b px-4 py-4 sm:px-5">
          <h2 id="dashboard-feedback" className="text-xl">Замечания и предложения</h2>
          <Button asChild variant="ghost" size="sm" className="ml-auto">
            <Link href="/admin/feedback">Все обращения<ArrowRight aria-hidden="true" /></Link>
          </Button>
        </div>
        {items.length > 0 ? (
          <ul aria-label="Активные обращения" className="divide-y">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={`/admin/feedback/${item.id}`} className="block space-y-1 px-4 py-3 hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span className="font-semibold">№ {item.number}</span>
                    <span>{feedbackKindLabels[item.kind]}</span>
                    <Badge variant="outline">{feedbackStatusLabels[item.status]}</Badge>
                    <time dateTime={item.createdAt.toISOString()} className="text-xs text-muted-foreground tabular-nums">{feedbackDate(item.createdAt)}</time>
                  </div>
                  <p className="line-clamp-2 wrap-anywhere text-sm">{item.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-5 text-sm text-foreground/75 sm:px-5">Активных обращений нет.</p>}
      </Card>
    </section>
  )
}
