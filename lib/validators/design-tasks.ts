import { z } from "zod"
import { DESIGN_TASK_MAX_FILE_BYTES, DESIGN_TASK_MAX_FILES, designTaskViews } from "@/types/design-tasks"

export const designTaskIdSchema = z.string().uuid()
const requestId = designTaskIdSchema
const version = z.number().int().positive()
const message = z.string().trim().min(1, "Введите текст").max(8000)
const fileName = z.string().trim().min(1).max(255).regex(/^[^/\\\p{Cc}]+$/u, "Укажите имя файла")
const files = z.array(z.object({ uploadId: designTaskIdSchema, name: fileName }).strict()).max(DESIGN_TASK_MAX_FILES, "Добавьте не более 20 файлов за раз")
  .refine((entries) => new Set(entries.map(({ uploadId }) => uploadId)).size === entries.length, "Файлы должны различаться")

export const designTaskCreateSchema = z.object({
  requestId,
  title: z.string().trim().min(1, "Введите название").max(200),
  description: z.string().trim().max(8000).optional(),
  assigneeId: designTaskIdSchema,
  dueDate: z.string().date().nullish(),
  files: files.default([]),
}).strict()

export const designTaskActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), requestId, version }).strict(),
  z.object({ action: z.literal("submit"), requestId, version, text: z.string().trim().max(8000).optional(), files: files.default([]) }).strict(),
  z.object({ action: z.literal("return"), requestId, version, text: message }).strict(),
  z.object({ action: z.literal("approve"), requestId, version }).strict(),
  z.object({ action: z.literal("reassign"), requestId, version, assigneeId: designTaskIdSchema }).strict(),
  z.object({ action: z.literal("comment"), requestId, text: message }).strict(),
]).refine((input) => input.action !== "submit" || Boolean(input.text || input.files.length), "Добавьте комментарий или файл результата")

export const designTaskUploadSchema = z.object({
  requestId,
  taskId: designTaskIdSchema.optional(),
  version: version.optional(),
  size: z.number().int().min(1).max(DESIGN_TASK_MAX_FILE_BYTES),
}).strict().refine((input) => Boolean(input.taskId) === Boolean(input.version), "Обновите карточку задачи")

export const designTaskMoveSchema = z.object({
  assigneeId: designTaskIdSchema,
  id: designTaskIdSchema,
  beforeId: designTaskIdSchema.nullable(),
  queueVersion: z.number().int().nonnegative(),
}).strict()

export const designTaskQuerySchema = z.object({
  view: z.enum(designTaskViews).default("queue"),
  scope: z.enum(["team", "mine"]).default("team"),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
})

export const designTaskSettingsSchema = z.object({
  authorIds: z.array(designTaskIdSchema).max(2000).transform((ids) => [...new Set(ids)]),
  departmentIds: z.array(designTaskIdSchema).max(2000).transform((ids) => [...new Set(ids)]),
}).strict()

export type DesignTaskCreate = z.output<typeof designTaskCreateSchema>
export type DesignTaskChange = z.output<typeof designTaskActionSchema>
export type DesignTaskMove = z.output<typeof designTaskMoveSchema>
export type DesignTaskQuery = z.output<typeof designTaskQuerySchema>
export type DesignTaskUpload = z.output<typeof designTaskUploadSchema>
