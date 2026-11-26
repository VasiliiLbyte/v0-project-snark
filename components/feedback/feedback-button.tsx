"use client"

import { useState } from "react"
import { MessageSquarePlus } from "lucide-react"
import { Dialog, DialogTrigger } from "@/components/ui/dialog"
import { FeedbackForm } from "@/components/feedback/feedback-form"

export function FeedbackButton() {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label="Замечания и предложения"
          className="flex shrink-0 items-center gap-2 rounded-lg p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white md:px-3">
          <MessageSquarePlus className="size-5" aria-hidden="true" />
          <span className="hidden text-sm xl:inline">Замечания и предложения</span>
        </button>
      </DialogTrigger>
      {open && <FeedbackForm onClose={() => setOpen(false)} />}
    </Dialog>
  )
}
