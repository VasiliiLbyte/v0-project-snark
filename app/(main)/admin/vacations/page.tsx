import { AdminVacationsTable } from "@/components/admin/admin-vacations-table"
import { requireAdminSession } from "@/lib/auth/server-session"
import { loadAdminVacations } from "@/lib/portal-data/loaders"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Отпуска — Админ-панель",
}

export default async function AdminVacationsPage() {
  await requireAdminSession()
  const items = await loadAdminVacations({ status: "pending" })
  return <AdminVacationsTable initial={items} />
}
