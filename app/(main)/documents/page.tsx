import { Documents } from "@/components/pages/documents"
import { getServerDepartmentId, getServerSession } from "@/lib/auth/server-session"
import { loadDocumentsData } from "@/lib/portal-data/loaders"

export const dynamic = "force-dynamic"

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = searchParams ? await searchParams : {}
  const category = typeof params.category === "string" ? params.category : undefined
  const search = typeof params.search === "string" ? params.search : undefined
  const pageRaw = typeof params.page === "string" ? Number(params.page) : undefined
  const limitRaw = typeof params.limit === "string" ? Number(params.limit) : undefined
  const page = typeof pageRaw === "number" && Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : undefined
  const limit =
    typeof limitRaw === "number" && Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined

  // A-5: роль/пользователь — из заголовков, установленных middleware (x-user-id/role
  // берутся из верифицированного JWT). departmentId резолвится на сервере из БД
  // (getServerDepartmentId), а НЕ из заголовка: middleware намеренно не инжектит
  // x-user-department (в JWT его нет; edge + БД = антипаттерн) и удаляет
  // подделанный клиентский. Для admin/hr_manager отдел не нужен — они видят всё.
  const session = await getServerSession()
  const role = session?.role ?? "employee"
  const userId = session?.userId
  let departmentId: string | null | undefined
  if (userId && role !== "admin" && role !== "hr_manager") {
    departmentId = await getServerDepartmentId(userId)
  }

  const data = await loadDocumentsData({ category, search, page, limit }, { role, userId, departmentId })
  return <Documents data={data} />
}
