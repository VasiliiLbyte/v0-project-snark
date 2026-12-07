import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { respond, headers } from "@/lib/contact-network/http"
import { active } from "@/lib/contact-network/server"
import images from "@/lib/contact-network/images.json"

const decoded = new Map<string, Uint8Array<ArrayBuffer>>()

export function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => {
    await active(requireAuth(request).userId)
    const { id } = await params
    if (!Object.hasOwn(images, id)) return new Response(null, { status: 404, headers })
    let png = decoded.get(id)
    if (!png) {
      png = Buffer.from(images[id as keyof typeof images], "base64")
      decoded.set(id, png)
    }
    return new Response(png, {
      headers: {
        "Cache-Control": "private, max-age=31536000, immutable",
        "Content-Type": "image/png",
        "X-Content-Type-Options": "nosniff",
      },
    })
  })
}
