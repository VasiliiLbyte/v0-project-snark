// Offline conversion. Only the document content is read. Scripts and external resources stay disabled.
import { JSDOM } from "jsdom"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const source = readFileSync(process.argv[2])
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex")
const doc = new JSDOM(source.toString("utf8")).window.document
const images = {}
const allowed = new Set("div span h1 h2 ol li table tbody tr th td br".split(" "))
const clean = (value) => value.replace(/\s+/g, " ").trim()
const pages = Array.from(doc.querySelectorAll(".page"), (page, i) => {
  const number = i + 1
  if (Number(page.dataset.n) !== number) throw Error("Unexpected page order")
  const text = (selector) => clean(page.querySelector(selector)?.textContent ?? "")
  const panel = page.parentElement.querySelector(".pan")
  const title =
    clean([panel?.dataset.num, panel?.dataset.name].filter(Boolean).join(" ")) || text(".cont, h1, .pt") || "Обложка"
  const figures = []
  function convert(node) {
    if (node.nodeType === 3) return node.data.trim() ? node.data : ""
    const tag = node.localName
    if (tag === "img") {
      const match = /^data:image\/png;base64,([\w+/=]+)$/.exec(node.getAttribute("src"))
      if (!match) throw Error("Expected embedded PNG")
      const bytes = Buffer.from(match[1], "base64")
      const id = hash(bytes)
      images[id] = match[1]
      const card = node.closest(".card")
      const detail = node.closest(".mt")
      const label = detail
        ? clean([title, detail.querySelector(".mn")?.textContent, detail.querySelector(".mm")?.textContent].join(" · "))
        : card
          ? clean([".cn", ".cm", ".ce2"].map((s) => card.querySelector(s)?.textContent).join(" "))
          : title
      figures.push({ id, label: label || title, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) })
      return { figure: figures.length - 1 }
    }
    if (!allowed.has(tag)) throw Error("Unexpected tag " + tag)
    const kind = node.classList[0] || ""
    const destination =
      kind === "ce" ? node.lastElementChild.textContent : kind === "cp" ? node.textContent.match(/\d+/)?.[0] : null
    return {
      tag,
      kind,
      ...(destination && { to: Number(destination) }),
      children: Array.from(node.childNodes, convert).filter(Boolean),
    }
  }
  const body = convert(page.querySelector(".body"))
  const search = clean(page.querySelector(".body").textContent)
  return { number, title, group: text(".run"), color: page.style.getPropertyValue("--g"), search, figures, body }
})
if (pages.length !== 162 || pages.flatMap((p) => p.figures).length !== 290) throw Error("Incomplete M3")
const output = (file, data) =>
  writeFileSync(new URL("../lib/contact-network/" + file + ".json", import.meta.url), data + "\n")
output(
  "pages",
  '{"source":"' + hash(source) + '","pages":[\n' + pages.map((p) => JSON.stringify(p)).join(",\n") + "\n]}",
)
output("images", JSON.stringify(images, null, 2))
