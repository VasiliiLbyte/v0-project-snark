import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { respond } from "@/lib/contact-network/http"
import { addRemark, readReview } from "@/lib/contact-network/server"
export function GET(request: NextRequest) {
  return respond(() => readReview(requireAuth(request).userId))
}
export function POST(request: NextRequest) {
  return respond(async () => addRemark(requireAuth(request).userId, await request.json()), 201)
}
