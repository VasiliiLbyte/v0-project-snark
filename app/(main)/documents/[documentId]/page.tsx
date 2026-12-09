import { notFound, redirect } from "next/navigation"
import { getServerSession } from "@/lib/auth/server-session"
import { AuthError } from "@/lib/auth/request-auth"
import { viewAlbum } from "@/lib/contact-network/server"
import { content } from "@/lib/contact-network/content"
import { findDocument } from "@/lib/contact-network/model"
import { Album } from "@/components/contact-network/album"

type Props = { params: Promise<{ documentId: string }> }
export async function generateMetadata({ params }: Props) {
  return { title: findDocument((await params).documentId)?.title }
}
export default async function Page({ params }: Props) {
  const session = await getServerSession()
  if (!session) redirect("/login")
  const { documentId } = await params
  if (!findDocument(documentId)) notFound()
  const { doc, pages } = content(documentId)
  try {
    await viewAlbum(doc.id, session.userId)
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) redirect("/forbidden")
    throw error
  }
  return <Album key={session.userId + doc.id} doc={doc} pages={pages} />
}
