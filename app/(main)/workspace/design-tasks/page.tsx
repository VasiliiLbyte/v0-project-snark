import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { DesignTaskWorkspace } from "@/components/design-tasks/design-task-workspace"
import { getServerSession } from "@/lib/auth/server-session"
import { getDesignTaskActor } from "@/lib/design-tasks/access"
import { DesignTaskError } from "@/lib/design-tasks/policy"
import { getDesignTaskDetail, listDesignTaskBoard } from "@/lib/design-tasks/read"
import { WORKSPACE_LABEL, WORKSPACE_PATH } from "@/lib/navigation/sections"
import { designTaskIdSchema, designTaskQuerySchema } from "@/lib/validators/design-tasks"
import { DESIGN_TASKS_TITLE, type DesignTaskScope } from "@/types/design-tasks"

export const metadata = { title: DESIGN_TASKS_TITLE }
export const dynamic = "force-dynamic"

export default async function DesignTasksPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession()
  if (!session) redirect("/login")
  const actor = await getDesignTaskActor(session.userId)
  if (!actor) redirect("/forbidden")

  const { task, ...params } = await searchParams
  const parsed = designTaskQuerySchema.safeParse(params)
  const query = parsed.success ? parsed.data : designTaskQuerySchema.parse({})
  const scope: DesignTaskScope = !actor.canAssign || (actor.canExecute && query.scope === "mine") ? "mine" : "team"
  const id = designTaskIdSchema.safeParse(task)
  const [board, detail] = await Promise.all([
    listDesignTaskBoard(actor, { ...query, scope }),
    id.success ? getDesignTaskDetail(actor, id.data).catch((error: unknown) => {
      if (error instanceof DesignTaskError && error.status === 404) return null
      throw error
    }) : null,
  ])

  return (
    <div className="mx-auto w-full min-w-0 max-w-[96rem] space-y-5 pb-6">
      <Link href={WORKSPACE_PATH} className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" /> {WORKSPACE_LABEL}
      </Link>
      <h1 id="design-tasks-heading" tabIndex={-1} className="text-3xl leading-tight text-primary sm:text-4xl">{DESIGN_TASKS_TITLE}</h1>
      <DesignTaskWorkspace access={{ userId: actor.userId, name: actor.name, canAssign: actor.canAssign, canExecute: actor.canExecute }}
        board={board} scope={scope} view={query.view} task={detail} taskId={id.success ? id.data : undefined} />
    </div>
  )
}
