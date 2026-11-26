"use client"

import Image from "next/image"
import { useState } from "react"
import { Maximize2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { feedbackFileLabels, type FeedbackFileKind } from "@/types/feedback"

function AttachmentImage({ src, label, full }: { src: string; label: string; full?: boolean }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return <span className="absolute inset-0 grid place-items-center px-3 text-center text-sm">
      Не удалось загрузить изображение
    </span>
  }

  return (
    <Image src={src} alt={label} fill unoptimized sizes={full ? "100vw" : "256px"}
      className="object-contain" onError={() => setFailed(true)} />
  )
}

export function FeedbackAttachments({ feedbackId, files }: {
  feedbackId: string; files: { id: string; kind: FeedbackFileKind }[];
}) {
  return (
    <ul className="flex flex-wrap gap-3" aria-label="Вложения">
      {files.map(({ id, kind }) => {
        const label = feedbackFileLabels[kind]
        const src = `/api/feedback/${feedbackId}/files/${id}`

        return (
          <li key={id} className="w-64 max-w-full">
            <Dialog>
              <DialogTrigger asChild>
                <button type="button" aria-label={`Увеличить: ${label}`}
                  className="group w-full cursor-zoom-in overflow-hidden rounded-lg border bg-background text-left hover:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <span className="relative block h-36 bg-muted">
                    <AttachmentImage src={src} label={label} />
                  </span>
                  <span className="flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
                    {label}
                    <Maximize2 className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
                  </span>
                </button>
              </DialogTrigger>
              <DialogContent aria-describedby={undefined} showCloseButton={false}
                className="top-0 left-0 z-[60] h-dvh max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-2 rounded-none border-0 bg-black p-3 text-white sm:max-w-none sm:p-4">
                <div className="flex items-center justify-between gap-3">
                  <DialogTitle className="text-base">{label}</DialogTitle>
                  <DialogClose asChild>
                    <Button type="button" size="icon" variant="ghost" aria-label="Закрыть просмотр"
                      className="size-11 text-white hover:bg-white/15 hover:text-white focus-visible:ring-white">
                      <X aria-hidden="true" />
                    </Button>
                  </DialogClose>
                </div>
                <div className="relative min-h-0 min-w-0">
                  <AttachmentImage src={src} label={label} full />
                </div>
              </DialogContent>
            </Dialog>
          </li>
        )
      })}
    </ul>
  )
}
