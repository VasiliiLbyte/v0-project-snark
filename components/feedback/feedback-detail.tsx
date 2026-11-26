import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { FeedbackAttachments } from "@/components/feedback/feedback-attachments"
import { FeedbackReviewForm } from "@/components/feedback/feedback-review-form"
import { feedbackDate, feedbackPerson } from "@/components/feedback/feedback-list"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import type { loadFeedbackDetail } from "@/lib/feedback/page-data"
import { feedbackKindLabels, feedbackStatusLabels } from "@/types/feedback"

export function FeedbackDetail({ item, admin }: { item: Awaited<ReturnType<typeof loadFeedbackDetail>>; admin: boolean }) {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href={admin ? "/admin/feedback" : "/profile/feedback"}
        className="inline-flex items-center gap-2 rounded text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" /> {admin ? "К реестру" : "Мои обращения"}
      </Link>
      <Card className="gap-3 p-5">
        <h1 className="text-2xl font-bold text-primary">Обращение № {item.number}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{feedbackKindLabels[item.kind]}</span>
          <Badge variant="outline">{feedbackStatusLabels[item.status]}</Badge>
          <time dateTime={item.createdAt.toISOString()} className="text-muted-foreground">{feedbackDate(item.createdAt)}</time>
        </div>
        {admin && (
          <div className="space-y-1 text-sm">
            <p className="wrap-anywhere">Автор — {feedbackPerson(item)}</p>
            <p className="wrap-anywhere">Страница — <a href={item.pagePath} className="text-secondary underline">{item.pagePath}</a></p>
          </div>
        )}
        <p className="whitespace-pre-wrap wrap-anywhere">{item.description}</p>
        {item.files.length > 0 && <FeedbackAttachments feedbackId={item.id} files={item.files} />}
      </Card>
      {admin ? (
        <>
          <Card className="gap-3 p-5">
            <h2 className="text-lg font-semibold">Рассмотрение</h2>
            <FeedbackReviewForm key={item.version} id={item.id} version={item.version} status={item.status} reply={item.reply} />
          </Card>
          <Card className="gap-3 p-5">
            <h2 className="text-lg font-semibold">История</h2>
            <ul className="divide-y text-sm">
              {item.events.map((event) => (
                <li key={event.id} className="flex flex-wrap gap-x-3 gap-y-1 py-2">
                  <time dateTime={event.createdAt.toISOString()}>{feedbackDate(event.createdAt)}</time>
                  <span className="wrap-anywhere">{feedbackPerson(event)}</span>
                  <span>{feedbackStatusLabels[event.status]}</span>
                  {event.replyChanged && <span className="text-muted-foreground">Ответ обновлён</span>}
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : (
        <Card className="gap-3 p-5">
          <h2 className="text-lg font-semibold">Ответ администратора</h2>
          <p className="whitespace-pre-wrap wrap-anywhere">{item.reply || "Ответа пока нет."}</p>
        </Card>
      )}
    </div>
  )
}
