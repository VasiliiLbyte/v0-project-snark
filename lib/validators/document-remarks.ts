import { z } from "zod"
import { album, kinds, maxLength, type Sheet } from "@/lib/contact-network/model"

const coordinate = z.number().finite().min(0).max(1)
export const reviewersSchema = z
  .object({
    previous: z.array(z.string().uuid()),
    ids: z.array(z.string().uuid()).transform((ids) => [...new Set(ids)]),
  })
  .strict()
export function remarkSchema(pages: Sheet[]) {
  return z
    .object({
      edition: z.literal(album.edition),
      kind: z.enum(kinds),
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
      ({ page, point }) => !point || !!(page && pages[page - 1]?.figures[point.figure]),
      "Выберите рисунок на указанной странице",
    )
}
