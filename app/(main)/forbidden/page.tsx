import Link from "next/link"
import { ShieldX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

/**
 * A-6: страница 403. Рендерится middleware через NextResponse.rewrite()
 * (статус 403 сохраняется), а также доступна напрямую по /forbidden.
 * Стиль — как остальные страницы портала (shadcn, фирменная палитра).
 */
export default function ForbiddenPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <Card className="w-full max-w-md p-10 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
          <ShieldX className="h-8 w-8 text-destructive" />
        </div>

        <p className="font-heading text-5xl font-bold tracking-tight text-primary">403</p>
        <h1 className="mt-3 font-heading text-2xl font-bold text-foreground">
          Недостаточно прав доступа
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          У вашей учётной записи нет прав для просмотра этого раздела. Если вы считаете, что это
          ошибка, — обратитесь к администратору портала.
        </p>

        <div className="mt-8 flex justify-center gap-3">
          <Button asChild variant="outline">
            <Link href="/dashboard">Вернуться на главную</Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}
