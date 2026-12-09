// @vitest-environment node
import { createHash } from "node:crypto"
import { expect, it, vi } from "vitest"
import { content } from "@/lib/contact-network/content"
import { documents, remarkKinds, sheetId, type Block } from "@/lib/contact-network/model"
import { indexSheet, searchSheets } from "@/lib/contact-network/search"
import { remarkSchema } from "@/lib/validators/document-remarks"
import { buildExport } from "@/lib/contact-network/export"
vi.mock("server-only", () => ({}))

const cases = [
  ["galvanic", "Г", 22, 30, 3],
  ["loads", "Н", 22, 21, 0],
  ["assembly", "С", 19, 29, 5],
] as const
it("разрешает только четыре известных документа", () => {
  expect(documents).toHaveLength(4)
  for (const id of ["unknown", "constructor", "__proto__", ""]) expect(() => content(id)).toThrow("Документ не найден")
})
for (const [id, prefix, count, images, jpegs] of cases) {
  it(id + " · все карточки, ссылки, рисунки и поиск по кодам", () => {
    const source = content(id)
    expect(source.pages).toHaveLength(count + 1)
    const index = source.pages.map(indexSheet)
    const links: string[] = []
    let total = 0,
      jpeg = 0
    for (const [i, page] of source.pages.entries()) {
      const code = i ? prefix + "-" + String(i).padStart(2, "0") : "p0"
      expect(sheetId(page)).toBe(code)
      if (i) expect(searchSheets(index, code)[0].number).toBe(i + 1)
      const figures: number[] = []
      function check(block: Block) {
        if (typeof block === "string") return
        if ("figure" in block) {
          figures.push(block.figure)
          return
        }
        if (block.anchor) links.push(block.anchor)
        expect([
          "div",
          "span",
          "h1",
          "h2",
          "p",
          "ul",
          "li",
          "table",
          "tbody",
          "tr",
          "th",
          "td",
          "a",
          "br",
          "b",
        ]).toContain(block.tag)
        block.children.forEach(check)
      }
      check(page.body)
      expect(figures).toEqual(page.figures.map((_, i) => i))
      for (const f of page.figures) {
        const bytes = Buffer.from(source.images[f.id], "base64")
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(f.id)
        total++
        if (bytes[0] === 255) jpeg++
      }
    }
    expect([total, jpeg]).toEqual([images, jpegs])
    expect(links).toHaveLength(count * 2)
    expect(new Set(links)).toEqual(new Set(source.pages.slice(1).map(sheetId)))
  })
  it(id + " · сервер проверяет документ, код и вид замечания, экспорт ведёт к карточке", () => {
    const { doc, pages } = content(id)
    const schema = remarkSchema(pages, doc)
    const card = {
      documentId: id,
      edition: "П1",
      cardCode: prefix + "-01",
      page: 2,
      point: { figure: 0, x: 0, y: 1 },
      kind: "Согласен",
      message: "Текст",
    }
    const general = { ...card, page: null, cardCode: null, point: null, kind: "Ошибка на странице" }
    for (const kind of remarkKinds(doc, true)) expect(schema.safeParse({ ...card, kind }).success).toBe(true)
    expect(schema.safeParse(general).success).toBe(true)
    for (const item of [
      { ...card, documentId: "contact-network" },
      { ...card, cardCode: "Ч-01" },
      { ...card, edition: "M3" },
      { ...card, kind: general.kind },
      { ...general, kind: card.kind },
      { ...general, page: 1, cardCode: "p0" },
    ])
      expect(schema.safeParse(item).success).toBe(false)
    const result = buildExport(
      pages,
      [{ ...card, id: "r", createdAt: new Date(), author: "Автор", authorId: null, department: null }],
      "https://example.test",
      new Date(),
      doc,
    )
    expect(result.filename).toContain(id + "-p1-")
    expect(result.data.remarks[0]).toMatchObject({ page: 1, cardCode: card.cardCode, products: pages[1].products })
    expect(decodeURIComponent(result.data.remarks[0].url)).toBe("https://example.test" + doc.path + "#" + card.cardCode)
  })
}
