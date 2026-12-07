import { AuthError } from "@/lib/auth/request-auth"
import { ZodError } from "zod"
export const headers = { "Cache-Control": "private, no-store" }
export async function respond(run: () => Promise<unknown>, status = 200) {
  try {
    const value = await run()
    return value instanceof Response ? value : Response.json(value, { status, headers })
  } catch (error) {
    if (error instanceof AuthError) return Response.json({ error: error.message }, { status: error.status, headers })
    if (error instanceof ZodError || error instanceof SyntaxError)
      return Response.json({ error: "Проверьте заполненные поля и редакцию альбома" }, { status: 400, headers })
    return Response.json({ error: "Не удалось выполнить запрос. Повторите попытку." }, { status: 500, headers })
  }
}
