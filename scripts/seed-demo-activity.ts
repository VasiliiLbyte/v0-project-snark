/**
 * seed:activity — досев задач / заявок / отпусков для плотного дашборда (demo-polish).
 * Идемпотентный top-up: доводит counts до целевых, не затирает существующие данные.
 *
 * Запуск: pnpm seed:activity
 * Требует: .env.local (DATABASE_URL, DEV_*_EMAIL), локальный Postgres.
 * NODE_ENV=production — запрещено.
 */
import { config } from "dotenv"
config({ path: ".env.local" })
import { count, eq, inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import { tasks, tickets, users, vacations } from "@/lib/db/schema"

if (process.env.NODE_ENV === "production") {
  throw new Error("seed:activity запрещён при NODE_ENV=production")
}

const DAY = 86400000
const now = new Date()

const TARGET_TASKS = 18
const TARGET_TICKETS = 8
const TARGET_OPEN_TICKETS = 4
const TARGET_VACATIONS = 5
const TARGET_PENDING_VACATIONS = 2

const TASK_STATUSES = ["new", "in_progress", "review", "done", "cancelled"] as const
type TaskStatus = (typeof TASK_STATUSES)[number]

const TASK_TITLES: Record<TaskStatus, string[]> = {
  new: [
    "Подготовить регламент онбординга",
    "Согласовать шаблон договора с подрядчиком",
    "Собрать KPI отдела за квартал",
    "Обновить список контактных лиц филиалов",
  ],
  in_progress: [
    "Внедрить чек-лист закрытия месяца",
    "Настроить уведомления по срокам задач",
    "Провести аудит доступов к документам",
    "Подготовить презентацию для руководства",
  ],
  review: [
    "Проверить черновик политики ИБ",
    "Ревью инструкции по отпускам",
    "Согласовать план обучения сотрудников",
  ],
  done: [
    "Опубликовать новость о запуске портала",
    "Закрыть заявку на обновление ПО",
    "Передать архив кадровых форм в HR",
    "Завершить инвентаризацию техники",
  ],
  cancelled: [
    "Отменённый пилот CRM (неактуально)",
    "Дублирующая заявка на переезд офиса",
  ],
}

const TICKET_SAMPLES: Array<{
  category: string
  subject: string
  description: string
  status: string
  priority: string
}> = [
  {
    category: "it",
    subject: "Не открывается корпоративная почта",
    description: "После обновления клиента письма не загружаются.",
    status: "new",
    priority: "high",
  },
  {
    category: "it",
    subject: "Нужен доступ к сетевому диску",
    description: "Требуется доступ к папке отдела для отчётов.",
    status: "in_progress",
    priority: "medium",
  },
  {
    category: "hr",
    subject: "Справка 2-НДФЛ за прошлый год",
    description: "Нужна справка для банка.",
    status: "new",
    priority: "low",
  },
  {
    category: "aho",
    subject: "Замена картриджа в принтере",
    description: "Принтер на 3 этаже печатает бледно.",
    status: "in_progress",
    priority: "medium",
  },
  {
    category: "it",
    subject: "Установка VPN на ноутбук",
    description: "Подготовить удалённый доступ для командировки.",
    status: "resolved",
    priority: "medium",
  },
  {
    category: "hr",
    subject: "Изменение личных данных в карточке",
    description: "Обновить номер телефона в справочнике.",
    status: "closed",
    priority: "low",
  },
  {
    category: "aho",
    subject: "Бронь переговорной на пятницу",
    description: "Нужна комната на 10 человек с 14:00.",
    status: "new",
    priority: "medium",
  },
  {
    category: "it",
    subject: "Сброс пароля корпоративного аккаунта",
    description: "Сотрудник не может войти после отпуска.",
    status: "in_progress",
    priority: "high",
  },
]

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const db = drizzle(pool)

  const adminEmail = process.env.DEV_ADMIN_EMAIL ?? "admin@snark.ru"
  const employeeEmail = process.env.DEV_EMPLOYEE_EMAIL ?? "employee@snark.ru"

  const [admin] = await db.select().from(users).where(eq(users.email, adminEmail)).limit(1)
  if (!admin) throw new Error(`Admin ${adminEmail} не найден — выполни pnpm seed:dev-users`)

  let [employee] = await db.select().from(users).where(eq(users.email, employeeEmail)).limit(1)
  if (!employee) {
    ;[employee] = await db.select().from(users).where(eq(users.role, "department_head")).limit(1)
  }
  if (!employee) throw new Error("Нет пользователя employee — выполни pnpm seed:dev-users / db:seed")

  const assignees = [admin.id, employee.id]

  // ---- tasks ----
  const [tasksTotal] = await db.select({ n: count() }).from(tasks)
  const statusRows = await db
    .select({ status: tasks.status, n: count() })
    .from(tasks)
    .groupBy(tasks.status)
  const byStatus = new Map<string, number>(statusRows.map((r) => [r.status, Number(r.n)]))

  const taskInserts: Array<{
    title: string
    description: string
    status: TaskStatus
    priority: "low" | "medium" | "high"
    creatorId: string
    assigneeId: string
    dueDate: string
    completedAt?: Date
    completionResult?: string
  }> = []

  // Сначала гарантируем ≥1 задачу на каждый статус
  for (const status of TASK_STATUSES) {
    if ((byStatus.get(status) ?? 0) === 0) {
      const title = TASK_TITLES[status][0]
      taskInserts.push({
        title,
        description: `Демо-задача (${status}) из seed:activity`,
        status,
        priority: status === "cancelled" ? "low" : status === "new" ? "high" : "medium",
        creatorId: admin.id,
        assigneeId: assignees[taskInserts.length % assignees.length],
        dueDate: new Date(now.getTime() + (7 + taskInserts.length) * DAY).toISOString().slice(0, 10),
        ...(status === "done"
          ? {
              completedAt: new Date(now.getTime() - 2 * DAY),
              completionResult: "Выполнено в срок",
            }
          : {}),
      })
      byStatus.set(status, 1)
    }
  }

  const currentTotal = Number(tasksTotal.n) + taskInserts.length
  let need = Math.max(0, TARGET_TASKS - currentTotal)
  let titleCursor = 0
  while (need > 0) {
    const status = TASK_STATUSES[titleCursor % TASK_STATUSES.length]
    const poolTitles = TASK_TITLES[status]
    const title = `${poolTitles[titleCursor % poolTitles.length]} (#${currentTotal + titleCursor + 1})`
    taskInserts.push({
      title,
      description: "Демо-активность для дашборда (seed:activity)",
      status,
      priority: (["low", "medium", "high"] as const)[titleCursor % 3],
      creatorId: admin.id,
      assigneeId: assignees[titleCursor % assignees.length],
      dueDate: new Date(now.getTime() + (10 + titleCursor) * DAY).toISOString().slice(0, 10),
      ...(status === "done"
        ? {
            completedAt: new Date(now.getTime() - DAY),
            completionResult: "Готово",
          }
        : {}),
    })
    titleCursor += 1
    need -= 1
  }

  if (taskInserts.length > 0) {
    await db.insert(tasks).values(taskInserts)
    console.log(`tasks: +${taskInserts.length}`)
  } else {
    console.log("tasks: целевое покрытие достигнуто, пропуск")
  }

  // ---- tickets ----
  const [ticketsTotal] = await db.select({ n: count() }).from(tickets)
  const [openTickets] = await db
    .select({ n: count() })
    .from(tickets)
    .where(inArray(tickets.status, ["new", "in_progress"]))

  const ticketInserts: typeof TICKET_SAMPLES = []
  let openCount = Number(openTickets.n)
  let ticketCount = Number(ticketsTotal.n)

  for (const sample of TICKET_SAMPLES) {
    if (ticketCount >= TARGET_TICKETS && openCount >= TARGET_OPEN_TICKETS) break
    const isOpen = sample.status === "new" || sample.status === "in_progress"
    if (ticketCount >= TARGET_TICKETS && isOpen && openCount >= TARGET_OPEN_TICKETS) continue
    if (ticketCount >= TARGET_TICKETS && !isOpen) continue
    // если open мало — предпочитаем открытые
    if (openCount < TARGET_OPEN_TICKETS && !isOpen && ticketCount + (TARGET_OPEN_TICKETS - openCount) >= TARGET_TICKETS) {
      continue
    }
    ticketInserts.push(sample)
    ticketCount += 1
    if (isOpen) openCount += 1
  }

  // если всё ещё мало open — добавить явные new
  while (openCount < TARGET_OPEN_TICKETS || ticketCount < TARGET_TICKETS) {
    const idx = ticketInserts.length
    ticketInserts.push({
      category: "it",
      subject: `Дополнительная заявка IT #${ticketCount + 1}`,
      description: "Демо-заявка из seed:activity",
      status: openCount < TARGET_OPEN_TICKETS ? "new" : "resolved",
      priority: "medium",
    })
    if (openCount < TARGET_OPEN_TICKETS) openCount += 1
    ticketCount += 1
    if (idx > 20) break // safety
  }

  if (ticketInserts.length > 0) {
    await db.insert(tickets).values(
      ticketInserts.map((t, i) => ({
        authorId: i % 2 === 0 ? employee.id : admin.id,
        category: t.category,
        subject: t.subject,
        description: t.description,
        status: t.status,
        priority: t.priority,
        assigneeId: t.status === "in_progress" ? admin.id : null,
        resolvedAt: t.status === "resolved" || t.status === "closed" ? new Date(now.getTime() - DAY) : null,
      }))
    )
    console.log(`tickets: +${ticketInserts.length}`)
  } else {
    console.log("tickets: целевое покрытие достигнуто, пропуск")
  }

  // ---- vacations ----
  const [vacTotal] = await db.select({ n: count() }).from(vacations)
  const [pendingVac] = await db
    .select({ n: count() })
    .from(vacations)
    .where(eq(vacations.status, "pending"))

  const vacationInserts: Array<{
    userId: string
    startDate: string
    endDate: string
    daysTotal: number
    daysRemaining: number
    status: string
    type: string
    comment: string
    approvedBy?: string | null
  }> = []

  let vacCount = Number(vacTotal.n)
  let pendingCount = Number(pendingVac.n)
  let offset = 21

  while (pendingCount < TARGET_PENDING_VACATIONS || vacCount < TARGET_VACATIONS) {
    const wantPending = pendingCount < TARGET_PENDING_VACATIONS
    const start = new Date(now.getTime() + offset * DAY)
    const days = wantPending ? 5 : 7
    const end = new Date(start.getTime() + (days - 1) * DAY)
    const status = wantPending ? "pending" : vacCount % 3 === 0 ? "rejected" : "approved"
    vacationInserts.push({
      userId: employee.id,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      daysTotal: days,
      daysRemaining: days,
      status,
      type: "annual",
      comment: wantPending
        ? "Демо-заявка на согласование (seed:activity)"
        : status === "approved"
          ? "Согласованный отпуск (seed:activity)"
          : "Отклонённая заявка (seed:activity)",
      approvedBy: status === "approved" ? admin.id : null,
    })
    vacCount += 1
    if (wantPending) pendingCount += 1
    offset += 14
    if (vacationInserts.length > 20) break
  }

  if (vacationInserts.length > 0) {
    await db.insert(vacations).values(vacationInserts)
    console.log(`vacations: +${vacationInserts.length}`)
  } else {
    console.log("vacations: целевое покрытие достигнуто, пропуск")
  }

  // summary
  const [t2] = await db.select({ n: count() }).from(tasks)
  const statusAfter = await db
    .select({ status: tasks.status, n: count() })
    .from(tasks)
    .groupBy(tasks.status)
  const [tk2] = await db.select({ n: count() }).from(tickets)
  const [open2] = await db
    .select({ n: count() })
    .from(tickets)
    .where(inArray(tickets.status, ["new", "in_progress"]))
  const [v2] = await db.select({ n: count() }).from(vacations)
  const [p2] = await db.select({ n: count() }).from(vacations).where(eq(vacations.status, "pending"))

  console.log("--- после seed:activity ---")
  console.log(`tasks: ${t2.n}`)
  console.log(
    "tasks by status:",
    statusAfter.map((r) => `${r.status}=${r.n}`).join(", ")
  )
  console.log(`tickets: ${tk2.n} (open new/in_progress: ${open2.n})`)
  console.log(`vacations: ${v2.n} (pending: ${p2.n})`)
  console.log("seed:activity завершён")
  await pool.end()
}

main().catch((err) => {
  console.error("seed:activity failed:", err)
  process.exit(1)
})
