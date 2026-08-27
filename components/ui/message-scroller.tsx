"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

type MessageScrollerContextValue = {
  viewportRef: React.RefObject<HTMLDivElement | null>
  scrollToEnd: (behavior?: ScrollBehavior) => void
  isNearBottom: () => boolean
}

const MessageScrollerContext = React.createContext<MessageScrollerContextValue | null>(
  null
)

const NEAR_BOTTOM_PX = 80

function MessageScrollerProvider({
  children,
  autoScroll = true,
}: {
  children: React.ReactNode
  autoScroll?: boolean
}) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null)
  const autoScrollRef = React.useRef(autoScroll)

  React.useEffect(() => {
    autoScrollRef.current = autoScroll
  }, [autoScroll])

  const isNearBottom = React.useCallback(() => {
    const el = viewportRef.current
    if (!el) return true
    return el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX
  }, [])

  const scrollToEnd = React.useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = viewportRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
  }, [])

  const value = React.useMemo(
    () => ({ viewportRef, scrollToEnd, isNearBottom }),
    [scrollToEnd, isNearBottom]
  )

  return (
    <MessageScrollerContext.Provider value={value}>
      {children}
    </MessageScrollerContext.Provider>
  )
}

function useMessageScroller(): MessageScrollerContextValue {
  const ctx = React.useContext(MessageScrollerContext)
  if (!ctx) {
    throw new Error("useMessageScroller must be used within MessageScroller")
  }
  return ctx
}

/** Scroll the message viewport to the end (newest messages). */
function useMessageScrollerScrollToEnd(): (behavior?: ScrollBehavior) => void {
  return useMessageScroller().scrollToEnd
}

function MessageScrollerRoot({
  className,
  children,
  autoScroll = true,
  ...props
}: React.ComponentProps<"div"> & { autoScroll?: boolean }) {
  return (
    <MessageScrollerProvider autoScroll={autoScroll}>
      <div
        data-slot="message-scroller"
        className={cn("relative flex min-h-0 flex-1 flex-col", className)}
        {...props}
      >
        {children}
      </div>
    </MessageScrollerProvider>
  )
}

function MessageScrollerViewport({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { viewportRef } = useMessageScroller()

  return (
    <div
      ref={viewportRef}
      data-slot="message-scroller-viewport"
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}
      {...props}
    >
      {children}
    </div>
  )
}

function MessageScrollerContent({
  className,
  children,
  dependency,
  ...props
}: React.ComponentProps<"div"> & {
  /** When this changes and the user is near the bottom, auto-scroll to end. */
  dependency?: unknown
}) {
  const { scrollToEnd, isNearBottom } = useMessageScroller()
  const prevDep = React.useRef(dependency)

  React.useEffect(() => {
    if (dependency === undefined) return
    if (prevDep.current === dependency) return
    prevDep.current = dependency
    if (isNearBottom()) {
      requestAnimationFrame(() => scrollToEnd("smooth"))
    }
  }, [dependency, isNearBottom, scrollToEnd])

  React.useEffect(() => {
    requestAnimationFrame(() => scrollToEnd("auto"))
    // Initial mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      data-slot="message-scroller-content"
      className={cn("flex flex-col gap-3 px-1 py-2", className)}
      {...props}
    >
      {children}
    </div>
  )
}

const MessageScroller = Object.assign(MessageScrollerRoot, {
  Provider: MessageScrollerProvider,
  Root: MessageScrollerRoot,
  Viewport: MessageScrollerViewport,
  Content: MessageScrollerContent,
})

export {
  MessageScroller,
  MessageScrollerProvider,
  MessageScrollerViewport,
  MessageScrollerContent,
  useMessageScroller,
  useMessageScrollerScrollToEnd,
}
