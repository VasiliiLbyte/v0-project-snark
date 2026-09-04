import { NextRequest, NextResponse } from "next/server"
import { and, asc, eq } from "drizzle-orm"
import { z } from "zod"
import { requireAuth, type AuthError } from "@/lib/auth/request-auth"
import { isMockDb } from "@/lib/config/mode"
import { db } from "@/lib/db/client"
import { taskLabelAssignments, taskLabels } from "@/lib/db/schema"
import { getTaskById } from "@/lib/repositories/tasks.repository"
import { apiErrorSchema } from "@/lib/validators/portal"

const createLabelSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#64748b"),
})

const assignSchema = z.object({
  taskId: z.string().uuid(),
  labelId: z.string().uuid(),
})

export async function GET(request: NextRequest) {
  try {
    requireAuth(request)
    if (isMockDb()) return NextResponse.json({ items: [] })
    const items = await db.select().from(taskLabels).orderBy(asc(taskLabels.name))
    return NextResponse.json({ items })
  } catch (error) {
    const known = error as Partial<AuthError>
    return NextResponse.json(
      apiErrorSchema.parse({
        error: known.message ?? "Не удалось загрузить метки",
        code: known.code ?? "AUTH_ERROR",
      }),
      { status: known.status ?? 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = requireAuth(request)
    const body = await request.json()
    if (body.taskId && body.labelId) {
      const parsed = assignSchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json(
          apiErrorSchema.parse({ error: "Некорректные данные", code: "INVALID_PAYLOAD" }),
          { status: 400 }
        )
      }
      const task = await getTaskById(parsed.data.taskId, auth.userId, auth.role)
      if (!task) {
        return NextResponse.json(
          apiErrorSchema.parse({ error: "Задача не найдена", code: "NOT_FOUND" }),
          { status: 404 }
        )
      }
      if (!isMockDb()) {
        await db
          .insert(taskLabelAssignments)
          .values({ taskId: parsed.data.taskId, labelId: parsed.data.labelId })
          .onConflictDoNothing()
      }
      return NextResponse.json({ ok: true })
    }

    const parsed = createLabelSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Некорректные данные метки", code: "INVALID_PAYLOAD" }),
        { status: 400 }
      )
    }
    if (isMockDb()) {
      return NextResponse.json({
        item: { id: crypto.randomUUID(), ...parsed.data, createdAt: new Date().toISOString() },
      })
    }
    const [item] = await db.insert(taskLabels).values(parsed.data).returning()
    return NextResponse.json({ item }, { status: 201 })
  } catch (error) {
    const known = error as Partial<AuthError>
    return NextResponse.json(
      apiErrorSchema.parse({
        error: known.message ?? "Не удалось сохранить метку",
        code: known.code ?? "INTERNAL_ERROR",
      }),
      { status: known.status ?? 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = requireAuth(request)
    const taskId = request.nextUrl.searchParams.get("taskId")
    const labelId = request.nextUrl.searchParams.get("labelId")
    if (!taskId || !labelId) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Нужны taskId и labelId", code: "INVALID_QUERY" }),
        { status: 400 }
      )
    }
    const task = await getTaskById(taskId, auth.userId, auth.role)
    if (!task) {
      return NextResponse.json(
        apiErrorSchema.parse({ error: "Задача не найдена", code: "NOT_FOUND" }),
        { status: 404 }
      )
    }
    if (!isMockDb()) {
      await db
        .delete(taskLabelAssignments)
        .where(and(eq(taskLabelAssignments.taskId, taskId), eq(taskLabelAssignments.labelId, labelId)))
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    const known = error as Partial<AuthError>
    return NextResponse.json(
      apiErrorSchema.parse({
        error: known.message ?? "Не удалось снять метку",
        code: known.code ?? "INTERNAL_ERROR",
      }),
      { status: known.status ?? 500 }
    )
  }
}
