import { Skeleton } from "@/components/ui/skeleton"

export default function ChatLoading() {
  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      <div className="hidden w-64 shrink-0 space-y-3 md:block">
        <Skeleton className="h-9 w-full" />
        {Array.from({ length: 8 }).map((_, idx) => (
          <Skeleton key={idx} className="h-12 w-full rounded-lg" />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-12 w-full rounded-lg" />
        <div className="flex-1 space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className={idx % 2 ? "ml-auto h-16 w-2/3 rounded-lg" : "h-16 w-2/3 rounded-lg"} />
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-lg" />
      </div>
    </div>
  )
}
