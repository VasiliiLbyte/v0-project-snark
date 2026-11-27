import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

const pluralRules = new Intl.PluralRules("ru")
const countLabels = { one: "активная задача", few: "активные задачи", many: "активных задач", other: "активных задач" }

export function WorkspaceActiveCount({ count }: { count: number | null }) {
  if (count === null) return <Badge variant="outline" className="bg-muted text-foreground/75">Не настроен</Badge>
  const category = pluralRules.select(count)
  const label = countLabels[category as keyof typeof countLabels] ?? countLabels.other

  return (
    <Badge variant="outline" className={cn(
      "shrink-0 tabular-nums",
      count > 0 ? "border-orange-200 bg-orange-100 text-orange-950" : "bg-muted text-foreground/75",
    )}>
      {count} {label}
    </Badge>
  )
}
