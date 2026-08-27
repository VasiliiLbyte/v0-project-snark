"use client"

import { useEffect, useRef, useState } from "react"
import { animate, motion, useInView } from "motion/react"
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Briefcase, CheckSquare, LifeBuoy, Users } from "lucide-react"
import { Card } from "@/components/ui/card"
import type { DashboardStats } from "@/lib/portal-data/dashboard-stats"

const KPI_ICONS: Record<string, typeof Users> = {
  employees: Users,
  activeTasks: CheckSquare,
  openTickets: LifeBuoy,
  pendingVacations: Briefcase,
}

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })

  useEffect(() => {
    if (!inView || !ref.current) return
    const node = ref.current
    const controls = animate(0, value, {
      duration: 1.1,
      ease: "easeOut",
      onUpdate: (latest) => {
        node.textContent = Math.round(latest).toLocaleString("ru-RU")
      },
    })
    return () => controls.stop()
  }, [inView, value])

  return <span ref={ref}>0</span>
}

interface DashboardStatsViewProps {
  stats: DashboardStats
}

export function DashboardStatsView({ stats }: DashboardStatsViewProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.kpis.map((kpi, index) => {
          const Icon = KPI_ICONS[kpi.key] ?? Users
          return (
            <motion.div
              key={kpi.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: index * 0.06, ease: "easeOut" }}
            >
              <div className="flex flex-row items-center gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-sm transition-shadow hover:shadow-md">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-2xl font-bold leading-none tabular-nums text-foreground">
                    <AnimatedNumber value={kpi.value} />
                  </p>
                  <p className="mt-1 truncate text-sm text-muted-foreground">{kpi.label}</p>
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-4 text-sm font-semibold text-foreground">Задачи по статусам</h3>
          <div className="h-56">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.tasksByStatus} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={0} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
                  <Tooltip
                    cursor={{ fill: "var(--muted)" }}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      fontSize: 12,
                      background: "var(--popover)",
                    }}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {stats.tasksByStatus.map((entry, index) => (
                      <Cell key={entry.key} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-4 text-sm font-semibold text-foreground">Штат по отделам</h3>
          <div className="h-56">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={stats.headcountByDepartment}
                  margin={{ top: 0, right: 12, left: 8, bottom: 0 }}
                >
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={110}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)" }}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      fontSize: 12,
                      background: "var(--popover)",
                    }}
                  />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} fill="var(--chart-2)" />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  )
}
