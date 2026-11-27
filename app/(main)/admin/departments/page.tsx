import { AdminDepartmentsTable } from "@/components/admin/admin-departments-table"
import { requireAdminSession } from "@/lib/auth/server-session"
import { loadAdminDepartments } from "@/lib/portal-data/loaders"
import { getPortalRepositoryServer } from "@/lib/repositories/portal-repository.server"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Подразделения — Админ-панель",
}

export default async function AdminDepartmentsPage() {
  await requireAdminSession()
  const [data, employees] = await Promise.all([
    loadAdminDepartments(),
    getPortalRepositoryServer().listAdminEmployees(),
  ])
  return <AdminDepartmentsTable initial={data} employees={employees.items} />
}
