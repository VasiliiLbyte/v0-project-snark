import "server-only"
import { and, count, eq, inArray, isNotNull } from "drizzle-orm"
import { db } from "@/lib/db/client"
import { departments, tasks, tickets, users, vacations } from "@/lib/db/schema"
import { isMockDb } from "@/lib/config/mode"
import { TASK_STATUS_LABEL } from "@/lib/portal-data/tasks-ui"
import type { TaskStatus } from "@/types/portal"

export interface DashboardStatItem {
  key: string
  label: string
  value: number
}

export interface DashboardStats {
  kpis: DashboardStatItem[]
  tasksByStatus: DashboardStatItem[]
  headcountByDepartment: DashboardStatItem[]
}

const TASK_STATUS_ORDER: TaskStatus[] = ["new", "in_progress", "review", "done", "cancelled"]

// Демо-данные для mock-режима (self-contained демо без БД).
const MOCK_STATS: DashboardStats = {
  kpis: [
    { key: "employees", label: "Сотрудников", value: 68 },
    { key: "activeTasks", label: "Активных задач", value: 24 },
    { key: "openTickets", label: "Открытых заявок", value: 7 },
    { key: "pendingVacations", label: "Заявок на отпуск", value: 3 },
  ],
  tasksByStatus: [
    { key: "new", label: "Новая", value: 9 },
    { key: "in_progress", label: "В работе", value: 11 },
    { key: "review", label: "На проверке", value: 4 },
    { key: "done", label: "Выполнена", value: 18 },
    { key: "cancelled", label: "Отменена", value: 2 },
  ],
  headcountByDepartment: [
    { key: "it", label: "IT-отдел", value: 14 },
    { key: "acc", label: "Бухгалтерия", value: 9 },
    { key: "hr", label: "Отдел кадров", value: 6 },
    { key: "sales", label: "Коммерческий", value: 21 },
    { key: "prod", label: "Производство", value: 18 },
  ],
}

export async function loadDashboardStats(): Promise<DashboardStats> {
  if (isMockDb()) {
    return MOCK_STATS
  }

  const [
    [employeesRow],
    [activeTasksRow],
    [openTicketsRow],
    [pendingVacationsRow],
    tasksByStatusRows,
    headcountRows,
  ] = await Promise.all([
    db.select({ value: count() }).from(users).where(eq(users.isActive, true)),
    db
      .select({ value: count() })
      .from(tasks)
      .where(inArray(tasks.status, ["new", "in_progress", "review"])),
    db
      .select({ value: count() })
      .from(tickets)
      .where(inArray(tickets.status, ["new", "in_progress"])),
    db.select({ value: count() }).from(vacations).where(eq(vacations.status, "pending")),
    db
      .select({ status: tasks.status, value: count() })
      .from(tasks)
      .groupBy(tasks.status),
    db
      .select({ name: departments.name, value: count() })
      .from(users)
      .innerJoin(departments, eq(users.departmentId, departments.id))
      .where(and(isNotNull(users.departmentId), eq(users.isActive, true)))
      .groupBy(departments.name),
  ])

  const taskCountByStatus = new Map<string, number>()
  for (const row of tasksByStatusRows) taskCountByStatus.set(row.status, Number(row.value))

  const tasksByStatus: DashboardStatItem[] = TASK_STATUS_ORDER.map((status) => ({
    key: status,
    label: TASK_STATUS_LABEL[status],
    value: taskCountByStatus.get(status) ?? 0,
  }))

  const headcountByDepartment: DashboardStatItem[] = headcountRows
    .map((row) => ({ key: row.name, label: row.name, value: Number(row.value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6)

  return {
    kpis: [
      { key: "employees", label: "Сотрудников", value: Number(employeesRow?.value ?? 0) },
      { key: "activeTasks", label: "Активных задач", value: Number(activeTasksRow?.value ?? 0) },
      { key: "openTickets", label: "Открытых заявок", value: Number(openTicketsRow?.value ?? 0) },
      {
        key: "pendingVacations",
        label: "Заявок на отпуск",
        value: Number(pendingVacationsRow?.value ?? 0),
      },
    ],
    tasksByStatus,
    headcountByDepartment,
  }
}
