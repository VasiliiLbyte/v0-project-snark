import { redirect } from "next/navigation"
import { getServerSession } from "@/lib/auth/server-session"
import { AuthError } from "@/lib/auth/request-auth"
import { viewAlbum } from "@/lib/contact-network/server"
import { pages } from "@/lib/contact-network/content"
import { album } from "@/lib/contact-network/model"
import { Album } from "@/components/contact-network/album"
export const metadata = { title: album.title }
export default async function Page() {
  const session = await getServerSession()
  if (!session) redirect("/login")
  try {
    await viewAlbum(session.userId)
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) redirect("/forbidden")
    throw error
  }
  return <Album key={session.userId} pages={pages} />
}
