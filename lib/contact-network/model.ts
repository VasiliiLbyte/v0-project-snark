export const album = {
  id: "contact-network",
  edition: "M3",
  date: "07.12.2026",
  title: "Альбом изделий контактной сети трамвая и троллейбуса",
  path: "/documents/contact-network",
  api: "/api/documents/contact-network",
}
export const kinds = ["Ошибка", "Вопрос", "Предложение", "Нет данных"] as const
export const maxLength = 4000
export type Point = { figure: number; x: number; y: number }
export type Figure = { id: string; label: string; width: number; height: number }
export type Block = string | { figure: number } | { tag: string; kind: string; to?: number; children: Block[] }
export type Sheet = {
  number: number
  title: string
  group: string
  color: string
  spaces?: number[]
  figures: Figure[]
  body: Block
}
export type Target = { page: number | null; point: Point | null }
export type Remark = Target & {
  id: string
  author: string
  authorId: string | null
  department: string | null
  kind: string
  message: string
  createdAt: string
}
export type Review = { all: boolean; items: Remark[] }
export type Person = { id: string; name: string; department: string | null }
export const normalize = (s: string) => s.toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ").trim()
export function subject(pages: Sheet[], target: Target) {
  if (!target.page) return "Альбом в целом"
  const page = pages[target.page - 1]
  const label = target.point ? page.figures[target.point.figure].label : page.title
  return "С. " + target.page + " · " + label
}
