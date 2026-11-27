/* eslint-disable no-console */
/**
 * seed:content — тестовый контент для ручного E2E-прогона Фазы 2.
 * Создаёт (только если пусто): новости, статьи базы знаний,
 * документы (public + restricted с реальными файлами в S3/MinIO),
 * заявку на отпуск от demo-сотрудника.
 *
 * Запуск: pnpm seed:content
 * Требует: .env.local (DATABASE_URL, S3_*, DEV_ADMIN_EMAIL), локальный Postgres и MinIO.
 * NODE_ENV=production — запрещено.
 */
import { config } from "dotenv"
config({ path: ".env.local" })
import { count, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import { s3FileStorage } from "@/lib/storage/s3-file-storage"
import {
  departments,
  documents,
  knowledgeArticles,
  news,
  users,
  vacations,
} from "@/lib/db/schema"

if (process.env.NODE_ENV === "production") {
  throw new Error("seed:content запрещён при NODE_ENV=production")
}

const DAY = 86400000
const now = new Date()

async function uploadText(objectKey: string, body: string, contentType = "text/plain; charset=utf-8") {
  const { uploadUrl } = await s3FileStorage.getPresignedUploadUrl({ objectKey, contentType })
  const res = await fetch(uploadUrl, {
    method: "PUT",
    body: new Uint8Array(Buffer.from(body, "utf8")),
    headers: { "Content-Type": contentType },
  })
  if (!res.ok) throw new Error(`S3 upload failed ${res.status} for ${objectKey}`)
  return objectKey
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const db = drizzle(pool)

  const adminEmail = process.env.DEV_ADMIN_EMAIL ?? "admin@snark.ru"
  const [admin] = await db.select().from(users).where(eq(users.email, adminEmail)).limit(1)
  if (!admin) throw new Error(`Admin ${adminEmail} не найден — выполни pnpm seed:dev-users`)

  // ---- news ----
  const newsCount = await db.select({ n: count() }).from(news)
  if (newsCount[0].n === 0) {
    await db.insert(news).values([
      {
        title: "Запуск корпоративного портала СНАРК",
        body: "Портал объединил задачи, чат, документы, отпуска и заявки. Добро пожаловать!\n\nПодробности — в разделе «Новости».",
        category: "company",
        status: "published",
        isPinned: true,
        authorId: admin.id,
        publishedAt: now,
      },
      {
        title: "Новый регламент работы с документами",
        body: "С 1 числа действует обновлённый порядок публикации документов: public — для всех, restricted — для отдела.",
        category: "company",
        status: "published",
        isPinned: false,
        authorId: admin.id,
        publishedAt: new Date(now.getTime() - DAY),
      },
    ])
    console.log("news: +2")
  } else {
    console.log("news: уже есть, пропуск")
  }

  // ---- knowledge ----
  const kCount = await db.select({ n: count() }).from(knowledgeArticles)
  if (kCount[0].n === 0) {
    await db.insert(knowledgeArticles).values([
      {
        title: "Как создать задачу и назначить исполнителя",
        content: "1. Откройте «Задачи» → «Новая задача». 2. Укажите название, исполнителя и срок. 3. Сохраните.\n\nЧек-лист, комментарии и вложения доступны в карточке задачи.",
        category: "general",
        isPublished: true,
        authorId: admin.id,
      },
      {
        title: "Порядок согласования отпуска",
        content: "Заявка подаётся во вкладке «Отпуск» профиля. HR или администратор согласовывает в разделе «Админ-панель → Отпуска».",
        category: "instructions",
        isPublished: true,
        authorId: admin.id,
      },
    ])
    console.log("knowledge: +2")
  } else {
    console.log("knowledge: уже есть, пропуск")
  }

  // ---- documents (нужен S3/MinIO) ----
  const docsCount = await db.select({ n: count() }).from(documents)
  if (docsCount[0].n === 0) {
    const [itDept] = await db
      .select()
      .from(departments)
      .where(eq(departments.name, "IT-отдел"))
      .limit(1)
    const dept = itDept ?? (await db.select().from(departments).limit(1))[0]
    if (!dept) throw new Error("В БД нет отделов — выполни pnpm db:seed")

    const keyPublic = `documents/seed/${crypto.randomUUID()}.txt`
    const keyRestricted = `documents/seed/${crypto.randomUUID()}.txt`
    const bodyPublic = "Регламент работы портала (public). Доступен всем сотрудникам.\nВерсия 1.0"
    const bodyRestricted =
      "Внутренний регламент IT-отдела (restricted). Виден только сотрудникам отдела.\nВерсия 1.0"
    await uploadText(keyPublic, bodyPublic)
    await uploadText(keyRestricted, bodyRestricted)

    await db.insert(documents).values([
      {
        title: "Регламент работы портала",
        category: "Регламенты",
        version: "1.0",
        fileName: "reglament-portala.txt",
        contentType: "text/plain",
        sizeBytes: Buffer.byteLength(bodyPublic, "utf8"),
        filePath: keyPublic,
        access: "public",
        departmentId: null,
        ownerLabel: "Администратор",
        createdBy: admin.id,
      },
      {
        title: "Внутренний регламент IT-отдела",
        category: "Инструкции",
        version: "1.0",
        fileName: "reglament-it.txt",
        contentType: "text/plain",
        sizeBytes: Buffer.byteLength(bodyRestricted, "utf8"),
        filePath: keyRestricted,
        access: "restricted",
        departmentId: dept.id,
        ownerLabel: "Администратор",
        createdBy: admin.id,
      },
    ])
    console.log(`documents: +2 (public + restricted, департамент=${dept.name})`)
  } else {
    console.log("documents: уже есть, пропуск")
  }

  // ---- vacation request ----
  const vCount = await db.select({ n: count() }).from(vacations)
  if (vCount[0].n === 0) {
    const demoEmail = process.env.DEMO_ACCOUNT_EMAIL ?? "i.ivanov@snark.ru"
    let [demoUser] = await db.select().from(users).where(eq(users.email, demoEmail)).limit(1)
    if (!demoUser) {
      ;[demoUser] = await db.select().from(users).where(eq(users.role, "department_head")).limit(1)
    }
    if (!demoUser) throw new Error("Нет пользователей с ролью employee — выполни pnpm db:seed")
    const start = new Date(now.getTime() + 14 * DAY)
    const end = new Date(start.getTime() + 6 * DAY)
    await db.insert(vacations).values({
      userId: demoUser.id,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      daysTotal: 7,
      daysRemaining: 7,
      status: "pending",
      type: "annual",
      comment: "Тестовая заявка от seed:content",
    })
    console.log("vacations: +1 (pending)")
  } else {
    console.log("vacations: уже есть, пропуск")
  }

  console.log("seed:content завершён")
  await pool.end()
}

main().catch((err) => {
  console.error("seed:content failed:", err)
  process.exit(1)
})
