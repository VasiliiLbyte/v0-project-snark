/**
 * Удаляет тестовые/смоук каналы чата из БД.
 * По умолчанию dry-run. Применить: --apply
 *
 * Паттерны имён: ACL-*, Смоук*, Тест N / Тест1 / Тест 1-3
 */
import { config } from "dotenv"
config({ path: ".env.local" })

import { inArray, or, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import { chatChannels } from "@/lib/db/schema"

const apply = process.argv.includes("--apply")

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL не задан. Проверьте .env.local")
  }

  const pool = new Pool({ connectionString })
  const db = drizzle(pool)

  try {
    const rows = await db
      .select({
        id: chatChannels.id,
        name: chatChannels.name,
        type: chatChannels.type,
      })
      .from(chatChannels)
      .where(
        or(
          sql`coalesce(${chatChannels.name}, '') ~* ${"^(ACL-|Смоук|Smoke)"}`,
          sql`coalesce(${chatChannels.name}, '') ~* ${"^Тест(\\s*[-–]?\\s*\\d|\\s+\\d)"}`,
          sql`coalesce(${chatChannels.name}, '') ~* ${"^Test\\s*\\d"}`
        )
      )

    console.log(`[cleanup-chat] Найдено каналов: ${rows.length}`)
    for (const row of rows) {
      console.log(`  - ${row.id} · ${row.type} · ${row.name ?? "(без названия)"}`)
    }

    if (!apply) {
      console.log("[cleanup-chat] Dry-run. Для удаления запустите с --apply")
      return
    }

    if (rows.length === 0) {
      console.log("[cleanup-chat] Нечего удалять")
      return
    }

    const ids = rows.map((row) => row.id)
    await db.delete(chatChannels).where(inArray(chatChannels.id, ids))
    console.log(`[cleanup-chat] Удалено: ${ids.length} (каскад members/messages)`)
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
