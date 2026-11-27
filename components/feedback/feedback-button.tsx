"use client"

import { MessageSquarePlus } from "lucide-react"
import { FeedbackForm } from "@/components/feedback/feedback-form"
import { useQuickTools } from "@/components/quick-tools/quick-tools-provider"
import { Dialog } from "@/components/ui/dialog"

export function FeedbackButton() {
  const tools = useQuickTools()
  if (!tools) return null

  return (
    <button type="button" aria-label="Замечания и предложения" aria-haspopup="dialog"
      onClick={(event) => tools.setFeedbackTrigger(event.currentTarget)}
      className="flex shrink-0 items-center gap-2 rounded-lg p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white md:px-3">
      <MessageSquarePlus className="size-5" aria-hidden="true" />
      <span className="hidden text-sm xl:inline">Замечания и предложения</span>
    </button>
  )
}

export function FeedbackDialog() {
  const tools = useQuickTools()
  const trigger = tools?.feedbackTrigger
  if (!tools || !trigger) return null

  return (
    <Dialog open onOpenChange={(open) => { if (!open) tools.setFeedbackTrigger(null) }}>
      <FeedbackForm
        onClose={() => tools.setFeedbackTrigger(null)}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (trigger.isConnected) trigger.focus({ preventScroll: true })
        }}
      />
    </Dialog>
  )
}
