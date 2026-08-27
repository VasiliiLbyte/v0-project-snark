import * as React from "react"
import { Download, FileIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return ""
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

function Attachment({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment"
      className={cn(
        "flex w-full max-w-sm items-center gap-3 rounded-xl border border-border/60 bg-background/80 px-3 py-2.5 shadow-sm",
        className
      )}
      {...props}
    />
  )
}

function AttachmentIcon({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-icon"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground",
        className
      )}
      {...props}
    >
      <FileIcon className="size-5" aria-hidden="true" />
    </div>
  )
}

function AttachmentMeta({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-meta"
      className={cn("min-w-0 flex-1", className)}
      {...props}
    />
  )
}

function AttachmentName({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="attachment-name"
      className={cn("truncate text-sm font-medium text-foreground", className)}
      {...props}
    />
  )
}

function AttachmentSize({
  className,
  bytes,
  children,
  ...props
}: React.ComponentProps<"p"> & { bytes?: number }) {
  return (
    <p
      data-slot="attachment-size"
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    >
      {children ?? (typeof bytes === "number" ? formatBytes(bytes) : null)}
    </p>
  )
}

function AttachmentDownload({
  className,
  href,
  fileName,
  ...props
}: React.ComponentProps<"a"> & { fileName?: string }) {
  return (
    <a
      data-slot="attachment-download"
      href={href}
      download={fileName}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      aria-label={fileName ? `Скачать ${fileName}` : "Скачать файл"}
      {...props}
    >
      <Download className="size-4" aria-hidden="true" />
    </a>
  )
}

export {
  Attachment,
  AttachmentIcon,
  AttachmentMeta,
  AttachmentName,
  AttachmentSize,
  AttachmentDownload,
  formatBytes,
}
