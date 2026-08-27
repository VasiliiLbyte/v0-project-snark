"use client"

import { useEffect, useRef, type KeyboardEvent } from "react"
import { Paperclip, SendHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { ChatMessage, Employee } from "@/types/portal"

interface MessageComposerProps {
  disabled: boolean
  value: string
  onChange: (value: string) => void
  onSend: () => void
  onAttachFile?: (file: File) => void
  replyTo: ChatMessage | null
  onClearReply: () => void
  mentionOpen: boolean
  mentionCandidates: Employee[]
  onInsertMention: (name: string) => void
}

export function MessageComposer({
  disabled,
  value,
  onChange,
  onSend,
  onAttachFile,
  replyTo,
  onClearReply,
  mentionOpen,
  mentionCandidates,
  onInsertMention,
}: MessageComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      if (!disabled && value.trim()) onSend()
    }
  }

  return (
    <div className="shrink-0 space-y-2 border-t border-border/60 pt-3">
      {replyTo ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-xs">
          <span className="line-clamp-1 text-muted-foreground">
            Ответ: <span className="text-foreground">{replyTo.body}</span>
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 shrink-0"
            onClick={onClearReply}
            aria-label="Отменить ответ"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ) : null}

      <form
        className="relative flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!disabled && value.trim()) onSend()
        }}
      >
        {onAttachFile ? (
          <>
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onAttachFile(file)
                event.target.value = ""
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-11 shrink-0 rounded-2xl"
              disabled={disabled}
              aria-label="Прикрепить файл"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="size-4" />
            </Button>
          </>
        ) : null}
        <div className="relative min-w-0 flex-1">
          {mentionOpen && mentionCandidates.length > 0 ? (
            <div className="absolute bottom-full left-0 z-20 mb-1 max-h-40 w-full overflow-y-auto rounded-xl border bg-popover p-1 shadow-md">
              {mentionCandidates.map((employee) => (
                <button
                  key={employee.userId}
                  type="button"
                  className="flex w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
                  onClick={() => onInsertMention(employee.name)}
                >
                  @{employee.name}
                </button>
              ))}
            </div>
          ) : null}
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Напишите сообщение… @имя для упоминания"
            disabled={disabled}
            rows={1}
            className="max-h-40 min-h-[44px] resize-none rounded-2xl py-3"
          />
        </div>
        <Button
          type="submit"
          size="icon"
          className="size-11 shrink-0 rounded-2xl"
          disabled={disabled || !value.trim()}
          aria-label="Отправить"
        >
          <SendHorizontal className="size-4" />
        </Button>
      </form>
    </div>
  )
}
