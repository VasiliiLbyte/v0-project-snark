import { z } from "zod"
import { SHOP_REMARK_CATEGORIES, SHOP_REMARK_SCOPES, SHOP_REMARK_TIME_PATTERN } from "@/types/shop-remarks"
import { shopRemarkFilesSchema } from "@/lib/validators/shop-remark-result-files"

export const shopRemarkIdSchema = z.string().uuid()
const date = z.string().date("Укажите дату в формате ДД.ММ.ГГГГ")
const category = z.enum(SHOP_REMARK_CATEGORIES, { message: "Выберите тип замечания" })

function requiredText(message: string, max: number) {
  return z.string().trim().min(1, message).max(max, `Не более ${max} символов`)
}

function optionalText(max: number) {
  return z.string().trim().max(max, `Не более ${max} символов`).nullish().transform((value) => value || null)
}

export const shopRemarkFieldsSchema = z.object({
  article: requiredText("Укажите артикул или объект", 200),
  launch: optionalText(100).optional(),
  reporter: optionalText(150),
  category,
  description: requiredText("Опишите замечание", 4000),
  receivedDate: date.optional(),
  receivedTime: z.string().regex(new RegExp(`^${SHOP_REMARK_TIME_PATTERN}$`), "Укажите время в формате ЧЧ:ММ").nullish(),
})

export const createShopRemarkSchema = shopRemarkFieldsSchema.extend({
  requestId: shopRemarkIdSchema,
  registrationFiles: shopRemarkFilesSchema.optional(),
}).strict()

const version = z.number().int().positive()
const reason = requiredText("Укажите причину", 2000)

export const shopRemarkActionSchema = z.discriminatedUnion("action", [
  shopRemarkFieldsSchema.extend({ action: z.literal("edit"), version }).strict(),
  z.object({
    action: z.literal("assign"), version, assigneeId: shopRemarkIdSchema, plannedDate: date,
    assigneeDepartmentId: shopRemarkIdSchema.nullish(),
    decision: optionalText(2000), reason: optionalText(2000),
  }).strict(),
  z.object({ action: z.literal("change_due"), version, plannedDate: date, reason }).strict(),
  z.object({ action: z.literal("start"), version }).strict(),
  z.object({
    action: z.literal("resolve"), version, actualDate: date,
    resolution: requiredText("Опишите, что сделано", 4000),
    resultFiles: shopRemarkFilesSchema.optional(),
  }).strict(),
  z.object({ action: z.literal("reject"), version, reason }).strict(),
  z.object({ action: z.literal("handoff"), version, handoffDate: date, noticeNumber: optionalText(150) }).strict(),
])

export const shopRemarkListQuerySchema = z.object({
  scope: z.enum(SHOP_REMARK_SCOPES).default("open"),
  q: z.string().trim().max(200).optional(),
  category: category.optional(),
  assigneeId: shopRemarkIdSchema.optional(),
  from: date.optional(),
  to: date.optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
}).refine(({ from, to }) => !from || !to || from <= to, {
  path: ["to"], message: "Конец периода должен быть не раньше начала",
})

export type CreateShopRemarkInput = z.output<typeof createShopRemarkSchema>
export type ShopRemarkActionInput = z.output<typeof shopRemarkActionSchema>
export type ShopRemarkListQuery = z.output<typeof shopRemarkListQuerySchema>
