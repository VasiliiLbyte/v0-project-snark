import { z } from "zod"
import { album, remarkKinds, maxLength, type Sheet, type DocumentInfo } from "@/lib/contact-network/model"

const coordinate = z.number().finite().min(0).max(1)
export const reviewersSchema = z
  .object({
    previous: z.array(z.string().uuid()),
    ids: z.array(z.string().uuid()).transform((ids) => [...new Set(ids)]),
  })
  .strict()
export function remarkSchema(pages: Sheet[], doc: DocumentInfo = album) {
  return z
    .object({
      edition: z.literal(doc.edition),
      ...(doc.id !== album.id ? { documentId: z.literal(doc.id), cardCode: z.string().nullable() } : {}),
      kind: z.string(),
      message: z
        .string()
        .trim()
        .min(1)
        .max(maxLength)
        .refine((s) => !s.includes("\0")),
      page: z.number().int().min(1).max(pages.length).nullable(),
      point: z.object({ figure: z.number().int().nonnegative(), x: coordinate, y: coordinate }).strict().nullable(),
    })
    .strict()
    .refine(
      ({ page, kind }) => remarkKinds(doc, page !== null).some((value) => value === kind),
      "Выберите вид замечания",
    )
    .refine(
      (input) =>
        doc.id === album.id ||
        (input.page !== 1 && input.cardCode === (input.page ? pages[input.page - 1]?.code : null)),
      "Проверьте код карточки",
    )
    .refine(
      ({ page, point }) => !point || !!(page && pages[page - 1]?.figures[point.figure]),
      "Выберите рисунок на указанной странице",
    )
}
