import { describe, it, expect } from "vitest"
import data from "@/lib/contact-network/pages.json"
import images from "@/lib/contact-network/images.json"
import { album, subject, type Block, type Sheet } from "@/lib/contact-network/model"
import { remarkSchema, reviewersSchema } from "@/lib/validators/document-remarks"
import { createHash } from "node:crypto"

const pages = data.pages as Sheet[]
describe("Макет M3", () => {
  it("сохраняет все страницы, ссылки, таблицы и рисунки", () => {
    expect(data.source).toBe("f29eda53c499f8067ae35f5ca2f738f6b208f2e41b92f237845a2ca962de3748")
    expect(pages).toHaveLength(162)
    let tables = 0,
      items = 0,
      figures = 0
    for (const [i, page] of pages.entries()) {
      expect(page.number).toBe(i + 1)
      const used: number[] = []
      function check(b: Block) {
        if (typeof b === "string") return
        if ("figure" in b) {
          used.push(b.figure)
          figures++
          return
        }
        if (b.tag === "table") tables++
        if (b.kind === "ttl") items++
        if (b.to !== undefined) expect(pages[b.to - 1]).toBeDefined()
        b.children.forEach(check)
      }
      check(page.body)
      expect(used).toEqual(page.figures.map((_, i) => i))
      for (const f of page.figures) {
        const bytes = Buffer.from(images[f.id as keyof typeof images], "base64")
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(f.id)
        expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([f.width, f.height])
      }
    }
    expect([tables, items, figures, Object.keys(images).length]).toEqual([67, 111, 290, 182])
  })
  const schema = remarkSchema(pages)
  const base = {
    edition: album.edition,
    page: 10,
    point: { figure: 0, x: 0, y: 1 },
    kind: "Ошибка",
    message: " Текст ",
  }
  it("принимает края рисунка, обычные и общие замечания", () => {
    expect(schema.parse(base).message).toBe("Текст")
    expect(subject(pages, base)).toContain("10101")
    for (const page of [1, 162, null]) expect(schema.safeParse({ ...base, page, point: null }).success).toBe(true)
  })
  it("отклоняет подмену автора, редакции, страницы и координат", () => {
    for (const change of [
      { authorId: "other" },
      { edition: "M4" },
      { message: " " },
      { kind: "?" },
      { page: null },
      { page: 1 },
      { page: 163 },
      { point: { ...base.point, x: 1.01 } },
      { point: { ...base.point, figure: 1 } },
    ])
      expect(schema.safeParse({ ...base, ...change }).success).toBe(false)
    expect(reviewersSchema.safeParse({ ids: ["invalid"] }).success).toBe(false)
  })
})
