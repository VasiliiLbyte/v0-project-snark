"use client"

export function TypingIndicator({ label = "Печатает" }: { label?: string }) {
  return (
    <div
      className="inline-flex items-center gap-2 rounded-2xl bg-muted px-3 py-2 text-xs text-muted-foreground"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <span className="flex items-center gap-1" aria-hidden="true">
        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:0ms]" />
        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:120ms]" />
        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:240ms]" />
      </span>
      <span>{label}</span>
    </div>
  )
}
