import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/auth/request-auth"
import { saveDesignTaskSettings } from "@/lib/design-tasks/access"
import { designTaskApiError, designTaskJson } from "@/lib/design-tasks/http"
import { designTaskSettingsSchema } from "@/lib/validators/design-tasks"

export async function PUT(request: NextRequest) {
  try {
    const { userId } = await requireRole(request, ["admin"])
    const input = designTaskSettingsSchema.parse(await request.json().catch(() => null))
    return designTaskJson({ settings: await saveDesignTaskSettings(userId, input) })
  } catch (error) {
    return designTaskApiError(error)
  }
}
