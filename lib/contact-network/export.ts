import { album as original, sheetId, type DocumentInfo, type Block, type Sheet, type Remark } from "./model"

export type ExportRemark = Omit<Remark, "createdAt"> & { createdAt: Date }

function text(block: Block): string {
  if (typeof block === "string") return block
  return "children" in block ? block.children.map(text).join("") : ""
}

function children(block: Block, kind: string) {
  if (typeof block === "string" || !("children" in block)) return []
  return block.children.filter(
    (child): child is Extract<Block, { kind: string }> =>
      typeof child === "object" && "kind" in child && child.kind === kind,
  )
}

function product(sheet: Sheet, figure?: number) {
  const title = children(sheet.body, "ttl")[0]
  if (title) {
    const name = children(title, "nm").map(text).join("").trim()
    return { designation: sheet.title.endsWith(name) ? sheet.title.slice(0, -name.length).trim() || null : null, name }
  }
  if (figure === undefined) return null
  const card = children(sheet.body, "grid")
    .flatMap((grid) => children(grid, "card"))
    .find((card) =>
      card.children.some((child) => typeof child === "object" && "figure" in child && child.figure === figure),
    )
  if (!card) return null
  return {
    designation: children(card, "cn").map(text).join("").trim() || null,
    name: children(card, "cm").map(text).join("").trim(),
  }
}

export function buildExport(
  pages: Sheet[],
  items: ExportRemark[],
  origin: string,
  now: Date,
  album: DocumentInfo = original,
) {
  const remarks = items.map((item) => {
    const sheet = item.page === null ? null : pages[item.page - 1]
    const point = item.point
    const figure = point && sheet?.figures[point.figure]
    if ((item.page !== null && !sheet) || (point && !figure))
      throw new Error("Не найдена привязка замечания к редакции")
    return {
      id: item.id,
      kind: item.kind,
      message: item.message,
      createdAt: item.createdAt.toISOString(),
      author: { id: item.authorId, name: item.authorId ? item.author : null, department: item.department },
      scope: point ? "figure" : sheet ? "page" : "album",
      page: sheet?.code ? sheet.number - 1 : (sheet?.number ?? null),
      pageTitle: sheet?.title ?? null,
      group: sheet?.group || null,
      ...(album.id !== original.id ? { cardCode: sheet?.code ?? null, products: sheet?.products ?? null } : {}),
      product: sheet && !sheet.code ? product(sheet, point?.figure) : null,
      url: new URL(album.path + "#" + (sheet ? sheetId(sheet) : "sheet-0"), origin).href,
      figure:
        point && figure
          ? { number: point.figure + 1, id: figure.id, label: figure.label, x: point.x, y: point.y }
          : null,
    }
  })
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
  return {
    filename: album.id + "-" + album.edition.toLowerCase().replace("п", "p") + "-remarks-" + day + ".json",
    data: {
      schemaVersion: 1,
      album: {
        id: album.id,
        title: album.title,
        edition: album.edition,
        date: album.date.split(".").reverse().join("-"),
      },
      exportedAt: now.toISOString(),
      count: remarks.length,
      remarks,
    },
  }
}
