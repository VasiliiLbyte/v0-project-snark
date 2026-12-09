import catalog from "./problems/catalog.json"
export const album = {
  id: "contact-network",
  edition: "M3",
  date: "07.12.2026",
  title: "Альбом изделий контактной сети трамвая и троллейбуса",
  path: "/documents/contact-network",
  api: "/api/documents/contact-network",
}
export const kinds = ["Ошибка", "Вопрос", "Предложение", "Нет данных"] as const
export const documents = [
  album,
  ...catalog.map((item) => ({ ...item, path: "/documents/" + item.id, api: "/api/documents/" + item.id })),
]
export type DocumentInfo = (typeof documents)[number]
export const findDocument = (id: string) => documents.find((item) => item.id === id)
const generalKinds = ["Предложение", "Вопрос", "Ошибка на странице"] as const
const cardKinds = ["Согласен", "Не согласен", "Вопрос", "Предложение", "Ошибка в карточке"] as const
export function remarkKinds(doc: DocumentInfo, card: boolean) {
  return doc.id === album.id ? kinds : card ? cardKinds : generalKinds
}
export const maxLength = 4000
export type Point = { figure: number; x: number; y: number }
export type Figure = { id: string; label: string; width: number; height: number }
export type Block =
  | string
  | { figure: number }
  | { tag: string; kind: string; to?: number; anchor?: string; colSpan?: number; children: Block[] }
export type Sheet = {
  number: number
  code?: string
  products?: string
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
export function sheetId(page: Sheet) {
  return page.code ?? "sheet-" + page.number
}
export function sheetLabel(page: Sheet) {
  return page.code === "p0" ? "Обзор" : (page.code ?? "С. " + page.number)
}
export function subject(pages: Sheet[], target: Target) {
  if (!target.page && pages[0]?.code) return "Документ в целом"
  if (!target.page) return "Альбом в целом"
  const page = pages[target.page - 1]
  const label = target.point ? page.figures[target.point.figure].label : page.title
  return sheetLabel(page) + " · " + label
}
