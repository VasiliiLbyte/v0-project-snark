import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { SHOP_REMARK_STATUS_LABEL, type ShopRemarkStatus, type ShopRemarkSummary } from "@/types/shop-remarks"

const statusStyles: Record<ShopRemarkStatus, string> = {
  new: "bg-muted text-foreground",
  assigned: "border-secondary/20 bg-secondary/10 text-secondary",
  in_progress: "border-secondary/20 bg-accent/15 text-secondary",
  resolved: "border-success/40 bg-success/15 text-foreground",
  rejected: "bg-muted text-foreground",
}

export function RemarkStatus({ remark }: { remark: Pick<ShopRemarkSummary, "status" | "isOverdue" | "wasLate"> }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant="outline" className={cn("font-medium", statusStyles[remark.status])}>
        {SHOP_REMARK_STATUS_LABEL[remark.status]}
      </Badge>
      {(remark.isOverdue || remark.wasLate) && (
        <Badge variant="outline" className="border-destructive/45 bg-destructive/10 text-foreground">
          {remark.isOverdue ? "Просрочено" : "С задержкой"}
        </Badge>
      )}
    </div>
  )
}
