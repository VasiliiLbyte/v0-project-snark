import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { CreateRemarkDialog } from "@/components/shop-remarks/create-remark-dialog"
import { RemarkDetailPanel } from "@/components/shop-remarks/remark-detail-panel"
import { RemarkRegister } from "@/components/shop-remarks/remark-register"
import { getServerSession } from "@/lib/auth/server-session"
import { WORKSPACE_LABEL, WORKSPACE_PATH } from "@/lib/navigation/sections"
import { getShopRemark, listShopRemarks } from "@/lib/repositories/shop-remarks.repository"
import { getShopRemarkActor, listShopRemarkDepartments } from "@/lib/shop-remarks/access"
import { shopRemarkToday } from "@/lib/shop-remarks/policy"
import { shopRemarksHref } from "@/lib/shop-remarks/ui"
import { shopRemarkIdSchema, shopRemarkListQuerySchema } from "@/lib/validators/shop-remarks"

export const dynamic = "force-dynamic"
export const metadata = { title: "Замечания цеха" }

export default async function ShopRemarksPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession()
  if (!session) redirect("/login")
  const actor = await getShopRemarkActor(session.userId)
  if (!actor) redirect("/forbidden")

  const { remark, ...params } = await searchParams
  const parsedQuery = shopRemarkListQuerySchema.safeParse(params)
  const query = parsedQuery.success ? parsedQuery.data : shopRemarkListQuerySchema.parse({})
  const parsedId = shopRemarkIdSchema.safeParse(remark)
  const [list, detail] = await Promise.all([
    listShopRemarks(actor, query),
    parsedId.success ? getShopRemark(actor, parsedId.data) : null,
  ])
  const departments = detail?.actions.includes("assign") ? await listShopRemarkDepartments() : []
  const today = shopRemarkToday()
  const registerQuery = { ...query, page: list.page }

  return (
    <div className="mx-auto w-full max-w-[96rem] space-y-6 pb-6">
      <nav aria-label="Навигация рабочего места">
        <Link href={WORKSPACE_PATH} className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {WORKSPACE_LABEL}
        </Link>
      </nav>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h1 id="shop-remarks-heading" tabIndex={-1} className="text-3xl leading-tight text-primary sm:text-4xl">Замечания цеха</h1>
          <p className="text-sm text-foreground/75 [overflow-wrap:anywhere]">{actor.departmentName}</p>
        </div>
        {actor.roles.includes("master") && <CreateRemarkDialog query={registerQuery} today={today} />}
      </header>
      <RemarkRegister list={list} query={registerQuery}
        queryError={parsedQuery.success ? undefined : "Не удалось применить параметры поиска. Показаны открытые замечания."} />
      <RemarkDetailPanel key={parsedId.success ? parsedId.data : "register"} opened={remark !== undefined}
        item={detail} registerHref={shopRemarksHref(registerQuery)} today={today} technologists={list.technologists} departments={departments} />
    </div>
  )
}
