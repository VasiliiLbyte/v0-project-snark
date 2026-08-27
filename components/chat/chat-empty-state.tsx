"use client"

import { MessageCircleHeart } from "lucide-react"

interface ChatEmptyStateProps {
  title: string
  hint: string
}

export function ChatEmptyState({ title, hint }: ChatEmptyStateProps) {
  return (
    <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/8 text-primary shadow-sm">
        <MessageCircleHeart className="size-8" aria-hidden="true" />
      </div>
      <p className="text-base font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hint}</p>
    </div>
  )
}
