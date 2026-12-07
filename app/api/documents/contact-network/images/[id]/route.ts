import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { respond, headers } from "@/lib/contact-network/http"
import { active } from "@/lib/contact-network/server"
import images from "@/lib/contact-network/images.json"

export function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => {
    await active(requireAuth(request).userId)
    const { id } = await params
    if (!Object.hasOwn(images, id)) return new Response(null, { status: 404, headers })
    return new Response(Buffer.from(images[id as keyof typeof images], "base64"), {
      headers: { ...headers, "Content-Type": "image/png", "X-Content-Type-Options": "nosniff" },
    })
  })
}
