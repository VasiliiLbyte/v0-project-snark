import { normalize, type Block, type Sheet } from "./model"

function bodyText(block: Block, separator = ""): string {
  if (typeof block === "string") return block
  return "children" in block ? block.children.map((child) => bodyText(child, separator)).join(separator) : ""
}

// The HTML importer skipped whitespace-only text nodes. Preserve precisely those
// word boundaries without sending the full text a second time.
export function compactSheet({ search, ...page }: Sheet & { search: string }): Sheet {
  const text = normalize(bodyText(page.body))
  const original = normalize(search)
  const spaces: number[] = []
  let offset = 0
  for (const char of original.split("")) {
    if (text[offset] === char) offset++
    else if (char === " ") spaces.push(offset)
    else throw new Error("Поисковый текст расходится с содержанием страницы " + page.number)
  }
  if (offset !== text.length) throw new Error("Неполный поисковый текст страницы " + page.number)
  return spaces.length ? { ...page, spaces } : page
}

export function indexSheet(page: Sheet) {
  const text = normalize(bodyText(page.body))
  let start = 0
  let restored = ""
  for (const end of page.spaces ?? []) {
    restored += text.slice(start, end) + " "
    start = end
  }
  return {
    number: page.number,
    ...(page.code ? { code: page.code } : {}),
    title: page.title,
    preview: bodyText(page.body, " ").replace(/\s+/g, " ").trim(),
    text: normalize([page.code ?? "", page.title, page.group, restored + text.slice(start)].join(" ")),
  }
}

export function exactSheet(p: ReturnType<typeof indexSheet>, q: string) {
  return p.code ? normalize(p.code) === q || (p.code !== "p0" && Number(q) === p.number - 1) : String(p.number) === q
}
export function searchSheets(index: ReturnType<typeof indexSheet>[], query: string) {
  const q = normalize(query)
  const exact = (p: (typeof index)[number]) => exactSheet(p, q)
  return index
    .filter((p) => exact(p) || p.text.includes(q) || normalize(p.preview).includes(q))
    .sort((a, b) => Number(exact(b)) - Number(exact(a)))
}
