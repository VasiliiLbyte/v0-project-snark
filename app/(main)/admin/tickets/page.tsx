import { AdminTicketsTable } from "@/components/admin/admin-tickets-table"
import { requireAdminSession } from "@/lib/auth/server-session"
import { loadAdminTickets, loadTicketCategories } from "@/lib/portal-data/loaders"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Заявки — Админ-панель",
}

export default async function AdminTicketsPage() {
  const session = await requireAdminSession()
  const [data, categories] = await Promise.all([
    loadAdminTickets({ page: 1, limit: 50 }),
    loadTicketCategories(false),
  ])
  return (
    <AdminTicketsTable
      initial={data}
      categories={categories.items}
      currentAdminId={session.userId}
    />
  )
}
