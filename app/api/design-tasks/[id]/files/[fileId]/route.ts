import { NextResponse, type NextRequest } from "next/server"
import { requireAuth } from "@/lib/auth/request-auth"
import { requireDesignTaskActor } from "@/lib/design-tasks/access"
import { getDesignTaskDownloadUrl } from "@/lib/design-tasks/files"
import { designTaskApiError, designTaskPrivateHeaders } from "@/lib/design-tasks/http"
import { getDesignTaskFile } from "@/lib/design-tasks/read"
import { designTaskIdSchema } from "@/lib/validators/design-tasks"

export async function GET(request: NextRequest, context: { params: Promise<{ id: string; fileId: string }> }) {
  try {
    const actor = await requireDesignTaskActor(requireAuth(request).userId)
    const params = await context.params
    const file = await getDesignTaskFile(actor, designTaskIdSchema.parse(params.id), designTaskIdSchema.parse(params.fileId))
    return NextResponse.redirect(await getDesignTaskDownloadUrl(file), { headers: designTaskPrivateHeaders })
  } catch (error) {
    return designTaskApiError(error)
  }
}
