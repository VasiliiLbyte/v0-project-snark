import { formatShopRemarkDate } from "@/lib/shop-remarks/ui"
import type { ShopRemarkSummary } from "@/types/shop-remarks"

export function RemarkReceipt({ receivedDate, receivedTime }: Pick<ShopRemarkSummary, "receivedDate" | "receivedTime">) {
  return (
    <time dateTime={receivedTime ? `${receivedDate}T${receivedTime}` : receivedDate} className="tabular-nums">
      {formatShopRemarkDate(receivedDate)}
      {receivedTime && <span className="block text-xs text-foreground/75">{receivedTime} МСК</span>}
    </time>
  )
}
