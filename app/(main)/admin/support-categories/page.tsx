import { AdminTicketCategoriesTable } from "@/components/admin/admin-ticket-categories-table"
import { requireAdminSession } from "@/lib/auth/server-session"
import { getPortalRepositoryServer } from "@/lib/repositories/portal-repository.server"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Категории поддержки — Админ-панель",
}

export default async function AdminSupportCategoriesPage() {
  await requireAdminSession()

  const data = await getPortalRepositoryServer().listTicketCategories(false)
  return <AdminTicketCategoriesTable initial={data} />
}
