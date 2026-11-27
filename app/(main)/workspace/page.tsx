import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowRight, BriefcaseBusiness } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { WorkspaceActiveCount } from "@/components/workspace/workspace-active-count"
import { getServerSession } from "@/lib/auth/server-session"
import { WORKSPACE_LABEL } from "@/lib/navigation/sections"
import { getWorkspaceTools } from "@/lib/workspace/catalog"

export const metadata = { title: WORKSPACE_LABEL }

export default async function WorkspacePage() {
  const session = await getServerSession()
  if (!session) redirect("/login")

  const tools = await getWorkspaceTools(session)

  return (
    <div className="mx-auto w-full max-w-[96rem] space-y-6 pb-6">
      <h1 className="text-3xl leading-tight text-primary sm:text-4xl">{WORKSPACE_LABEL}</h1>

      {tools.length === 0 ? (
        <Card className="min-h-48 items-center justify-center px-4 text-center">
          <BriefcaseBusiness className="size-8 text-secondary" aria-hidden="true" />
          <h2 className="text-lg">Инструменты пока не назначены</h2>
        </Card>
      ) : (
        <ul aria-label="Рабочие инструменты" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tools.map((tool) => {
            const available = tool.activeCount !== null
            const card = (
              <Card className={`h-full gap-4 p-5 ${available ? "transition-colors hover:border-ring" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <h2 className="text-xl text-primary">{tool.title}</h2>
                    {available && <p className="text-sm text-foreground/75 [overflow-wrap:anywhere]">{tool.context}</p>}
                  </div>
                  {available && <ArrowRight className="mt-1 size-5 shrink-0 text-secondary transition-transform group-hover:translate-x-1" aria-hidden="true" />}
                </div>
                <div><WorkspaceActiveCount count={tool.activeCount} /></div>
                {tool.duties.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {tool.duties.map((duty) => (
                      <Badge key={duty} variant="outline" className="border-secondary/20 bg-secondary/10 text-secondary">{duty}</Badge>
                    ))}
                  </div>
                )}
              </Card>
            )
            return (
              <li key={tool.href} className="min-w-0">
                {available ? (
                  <Link href={tool.href} className="group block h-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{card}</Link>
                ) : card}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
