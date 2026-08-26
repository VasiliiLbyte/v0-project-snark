"use client"

import { useEffect } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

/**
 * A-7: корневой error boundary (app/error.tsx) — общий UI ошибок вместо
 * дефолтной заглушки Next.js. Ловит ошибки во всех вложенных сегментах,
 * у которых нет своего error.tsx (у documents/contacts/profile — свои).
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("[portal] error boundary:", error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="w-full max-w-md p-10 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>

        <h1 className="font-heading text-2xl font-bold text-foreground">Что-то пошло не так</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          При загрузке раздела произошла ошибка. Попробуйте повторить, а если не поможет —
          обновите страницу или обратитесь к администратору портала.
        </p>
        {error.digest ? (
          <p className="mt-4 text-xs text-muted-foreground/70">Код ошибки: {error.digest}</p>
        ) : null}

        <div className="mt-8 flex justify-center gap-3">
          <Button onClick={reset}>
            <RefreshCw className="h-4 w-4" />
            Повторить
          </Button>
        </div>
      </Card>
    </div>
  )
}
