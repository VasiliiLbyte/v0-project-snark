import { requireAdminSession } from "@/lib/auth/server-session"
import { settings } from "@/lib/contact-network/server"
import { DocumentAccess } from "@/components/contact-network/access"
export const metadata = { title: "Права в документах" }
export default async function Page() {
  const { userId } = await requireAdminSession()
  return <DocumentAccess {...await settings(userId)} />
}
