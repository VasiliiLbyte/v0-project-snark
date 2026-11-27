import { requireAdminSession } from "@/lib/auth/server-session"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminSession()
  return children
}
