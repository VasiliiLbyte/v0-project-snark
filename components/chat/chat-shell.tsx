"use client"

import type { ReactNode } from "react"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

interface ChatShellProps {
  sidebar: ReactNode
  header: ReactNode
  messages: ReactNode
  composer: ReactNode
  mobileSidebarOpen: boolean
  onMobileSidebarOpenChange: (open: boolean) => void
  className?: string
}

export function ChatShell({
  sidebar,
  header,
  messages,
  composer,
  mobileSidebarOpen,
  onMobileSidebarOpenChange,
  className,
}: ChatShellProps) {
  return (
    <div
      className={cn(
        "grid h-full min-h-[520px] grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm lg:grid-cols-[320px_1fr]",
        className
      )}
    >
      <div className="hidden border-r border-border/60 bg-muted/20 p-4 lg:flex lg:flex-col">
        {sidebar}
      </div>

      <Sheet open={mobileSidebarOpen} onOpenChange={onMobileSidebarOpenChange}>
        <SheetContent side="left" className="w-[min(100%,320px)] p-4 sm:max-w-sm">
          <SheetHeader className="sr-only">
            <SheetTitle>Список чатов</SheetTitle>
          </SheetHeader>
          <div className="flex h-full flex-col pt-2">{sidebar}</div>
        </SheetContent>
      </Sheet>

      <section className="flex min-h-0 flex-col p-4">
        {header}
        <div className="mt-3 flex min-h-0 flex-1 flex-col">{messages}</div>
        {composer}
      </section>
    </div>
  )
}
