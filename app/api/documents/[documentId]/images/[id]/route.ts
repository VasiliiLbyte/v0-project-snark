import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { respond, headers } from "@/lib/contact-network/http"
import { active } from "@/lib/contact-network/server"
import { content } from "@/lib/contact-network/content"

const decoded = new Map<string, Uint8Array<ArrayBuffer>>()

export function GET(request: NextRequest, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  return respond(async () => {
    await active(requireAuth(request).userId)
    const { id, documentId } = await params
    const { images } = content(documentId)
    if (!Object.hasOwn(images, id)) return new Response(null, { status: 404, headers })
    let bytes = decoded.get(id)
    if (!bytes) {
      bytes = Buffer.from(images[id], "base64")
      decoded.set(id, bytes)
    }
    return new Response(bytes, {
      headers: {
        "Cache-Control": "private, max-age=31536000, immutable",
        "Content-Type": bytes[0] === 0xff ? "image/jpeg" : "image/png",
        "X-Content-Type-Options": "nosniff",
      },
    })
  })
}
