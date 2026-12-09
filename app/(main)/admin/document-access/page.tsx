import { notFound } from "next/navigation"
import { requireAdminSession } from "@/lib/auth/server-session"
import { settings } from "@/lib/contact-network/server"
import { album, findDocument } from "@/lib/contact-network/model"
import { DocumentAccess } from "@/components/contact-network/access"
export const metadata = { title: "Права в документах" }
export default async function Page({ searchParams }: { searchParams: Promise<{ document?: string | string[] }> }) {
  const { userId } = await requireAdminSession()
  const id = (await searchParams).document ?? album.id
  const doc = typeof id === "string" ? findDocument(id) : undefined
  if (!doc) notFound()
  return <DocumentAccess key={doc.id} doc={doc} {...await settings(doc.id, userId)} />
}
