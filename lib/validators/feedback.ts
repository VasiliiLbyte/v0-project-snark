import { z } from "zod"
import {
  feedbackDescriptionMax, feedbackFileKinds, feedbackImageMaxBytes, feedbackImageTypes,
  feedbackKinds, feedbackStatuses,
} from "@/types/feedback"

export const feedbackIdSchema = z.string().uuid()

// Keep the stored link same-origin, including after URL normalization.
export const feedbackPathSchema = z.string().max(500)
  .regex(/^\/(?!\/)[^\\?#\s\u0000-\u001f\u007f]*$/u)
  .refine((path) => !path.split("/").some((segment) => {
    try {
      const decoded = decodeURIComponent(segment)
      return decoded === "." || decoded === ".." || /[\/\\?#\u0000-\u001f\u007f]/u.test(decoded)
    } catch {
      return true
    }
  }))

const fileKind = z.enum(feedbackFileKinds)

export const feedbackUploadSchema = z.object({
  requestId: feedbackIdSchema,
  kind: fileKind,
  contentType: z.enum(feedbackImageTypes),
  sizeBytes: z.number().int().positive().max(feedbackImageMaxBytes),
}).strict()

const feedbackFiles = z.array(z.object({
  id: feedbackIdSchema,
  kind: fileKind,
}).strict()).max(2).refine((files) => new Set(files.map(({ kind }) => kind)).size === files.length,
  "Можно приложить один снимок и один файл с устройства")

export const feedbackCreateSchema = z.object({
  requestId: feedbackIdSchema,
  kind: z.enum(feedbackKinds),
  description: z.string().trim().min(1, "Опишите замечание или предложение").max(feedbackDescriptionMax),
  pagePath: feedbackPathSchema,
  files: feedbackFiles.default([]),
}).strict()

export const feedbackUpdateSchema = z.object({
  version: z.number().int().min(1).max(2_147_483_647),
  status: z.enum(feedbackStatuses),
  reply: z.string().trim().max(feedbackDescriptionMax),
}).strict()

export const feedbackQuerySchema = z.object({
  status: z.preprocess((value) => value === "" ? undefined : value, z.enum(feedbackStatuses).optional()),
  kind: z.preprocess((value) => value === "" ? undefined : value, z.enum(feedbackKinds).optional()),
  page: z.coerce.number().int().min(1).max(10000).default(1),
})

export type FeedbackCreateInput = z.output<typeof feedbackCreateSchema>
export type FeedbackUploadInput = z.output<typeof feedbackUploadSchema>
export type FeedbackUpdateInput = z.output<typeof feedbackUpdateSchema>
export type FeedbackQuery = z.output<typeof feedbackQuerySchema>
