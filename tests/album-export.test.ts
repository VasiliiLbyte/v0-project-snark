import { describe, expect, it } from "vitest"
import data from "@/lib/contact-network/pages.json"
import { buildExport, type ExportRemark } from "@/lib/contact-network/export"
import type { Sheet } from "@/lib/contact-network/model"

const pages = data.pages as Sheet[]
const now = new Date("2026-12-09T22:01:02.000Z")
const entry: ExportRemark = {
  id: "note",
  authorId: "user",
  author: "Тестовый автор",
  department: "Отдел",
  page: 32,
  point: null,
  kind: "Предложение",
  message: "Строка 1\n«Строка 2»",
  createdAt: now,
}
const file = (items: ExportRemark[]) => buildExport(pages, items, "https://example.test", now)

describe("Выгрузка замечаний M3", () => {
  it("создаёт пустой реестр с датой файла по Москве и временем выгрузки ISO", () => {
    const { filename, data } = file([])
    expect(filename).toBe("contact-network-m3-remarks-2026-12-10.json")
    expect(data).toMatchObject({
      schemaVersion: 1,
      album: { edition: "M3", date: "2026-12-07" },
      exportedAt: now.toISOString(),
      count: 0,
      remarks: [],
    })
  })
  it("сохраняет полное содержание и привязку к изделию, исключает посторонние поля", () => {
    const extra = { ...entry, email: "private", passwordHash: "hidden" }
    const row = file([extra]).data.remarks[0]
    expect(row).toEqual({
      id: "note",
      kind: entry.kind,
      message: entry.message,
      createdAt: now.toISOString(),
      author: { id: "user", name: entry.author, department: "Отдел" },
      scope: "page",
      page: 32,
      pageTitle: pages[31].title,
      group: "04 · Сцепная арматура",
      product: { designation: "10401", name: "Палец ПЦ (ПЦ 6 / 10 / 12 / 14 / 16 / 19)" },
      url: "https://example.test/documents/contact-network#sheet-32",
      figure: null,
    })
  })
  it("различает общие записи, удалённого автора и два рисунка на одном листе", () => {
    const rows = file([
      { ...entry, page: null, authorId: null, department: null },
      ...[0, 1].map((figure) => ({ ...entry, page: 112, point: { figure, x: 0, y: 1 } })),
    ]).data.remarks
    expect(rows[0]).toMatchObject({
      scope: "album",
      author: { id: null, name: null, department: null },
      page: null,
      group: null,
      product: null,
      figure: null,
    })
    for (const i of [0, 1]) {
      const image = pages[111].figures[i]
      expect(rows[i + 1]).toMatchObject({
        scope: "figure",
        figure: { id: image.id, number: i + 1, label: image.label, x: 0, y: 1 },
      })
    }
  })
  it("берёт обозначение и имя из конкретной карточки на обзорном листе", () => {
    const at = (page: number, figure: number) =>
      file([{ ...entry, page, point: { figure, x: 0, y: 0 } }]).data.remarks[0].product
    expect(at(147, 0)).toEqual({ designation: "19501", name: "Провод контактный МФ" })
    expect(at(155, 1)).toEqual({ designation: null, name: "Зажим универсальный ЗУ" })
    const range = pages[129].figures.findIndex((f) => f.label.startsWith("15211-11 …"))
    expect(at(130, range)?.designation).toBe("15211-11 … 15222-22")
  })
  it("сохраняет обозначение и наименование всех 111 карточек", () => {
    const cards = pages.filter((p) => JSON.stringify(p.body).includes('"kind":"ttl"'))
    expect(cards).toHaveLength(111)
    for (const sheet of cards) {
      const product = file([{ ...entry, page: sheet.number }]).data.remarks[0].product
      expect(product?.designation + " " + product?.name).toBe(sheet.title)
    }
  })
})
