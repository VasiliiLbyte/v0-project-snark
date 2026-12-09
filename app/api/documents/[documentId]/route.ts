import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { respond } from "@/lib/contact-network/http"
import { content } from "@/lib/contact-network/content"
import { addRemark, readReview } from "@/lib/contact-network/server"
type Context = { params: Promise<{ documentId: string }> }
export function GET(request: NextRequest, { params }: Context) {
  return respond(async () => {
    const { userId } = requireAuth(request)
    return readReview(content((await params).documentId), userId)
  })
}
export function POST(request: NextRequest, { params }: Context) {
  return respond(async () => {
    const { userId } = requireAuth(request)
    return addRemark(content((await params).documentId), userId, await request.json())
  }, 201)
}
