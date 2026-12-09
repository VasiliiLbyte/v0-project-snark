import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { headers, respond } from "@/lib/contact-network/http"
import { content } from "@/lib/contact-network/content"
import { exportReview } from "@/lib/contact-network/server"

export function GET(request: NextRequest, { params }: { params: Promise<{ documentId: string }> }) {
  return respond(async () => {
    const { userId } = requireAuth(request)
    // The reverse proxy terminates HTTPS. Next's internal URL can contain the container hostname.
    const host = request.headers.get("host") ?? request.nextUrl.host
    const protocol = request.headers.get("x-forwarded-proto") === "https" ? "https:" : request.nextUrl.protocol
    const origin = new URL(protocol + "//" + host).origin
    const { filename, body } = await exportReview(content((await params).documentId), userId, origin)
    return new Response(body, {
      headers: {
        ...headers,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + filename + '"',
        "X-Content-Type-Options": "nosniff",
      },
    })
  })
}
