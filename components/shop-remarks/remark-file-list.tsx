import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SHOP_REMARK_RESULT_FILE_FORMATS, type ShopRemarkFile } from "@/types/shop-remarks"

export function RemarkFileList({ remarkId, files, title }: { remarkId: string; files: ShopRemarkFile[]; title: string }) {
  if (files.length === 0) return null

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <h4 className="text-base">{title}</h4>
      <ul aria-label={title} className="divide-y">
        {files.map((file) => {
          const label = SHOP_REMARK_RESULT_FILE_FORMATS[file.kind].label
          return (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-medium [overflow-wrap:anywhere]">{label} · {file.fileName}</p>
                <p className="text-xs text-foreground/75 [overflow-wrap:anywhere]">Ревизия {file.revision}</p>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/shop-remarks/${remarkId}/files/${file.id}/download`} aria-label={`Скачать ${label} ${file.fileName}`}>
                  <Download aria-hidden="true" /> Скачать
                </a>
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
