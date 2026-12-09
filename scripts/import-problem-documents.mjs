// Offline conversion. JSDOM keeps script execution and external resource loading disabled.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { JSDOM } from "jsdom"
import sharp from "sharp"
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex")
const allowed = new Set("div span h1 h2 p ul li table tbody tr th td a br b".split(" "))
const output = new URL("../lib/contact-network/problems/", import.meta.url)
mkdirSync(output, { recursive: true })
const catalog = []
for (const [id, prefix, count, expectedImages] of [
  ["galvanic", "Г", 22, 30],
  ["loads", "Н", 22, 21],
  ["assembly", "С", 19, 29],
]) {
  const source = readFileSync(join(process.argv[2], "S022_problems_" + id + "_П1.html"))
  const doc = new JSDOM(source.toString("utf8")).window.document
  const meta = JSON.parse(doc.querySelector("#meta").textContent)
  if (meta.scope !== id || meta.edition !== "problems_P1") throw Error("Unexpected edition")
  const pages = [],
    images = {}
  const sections = Array.from(doc.querySelectorAll(".rv"))
  const codes = sections.map((e) => e.id)
  for (const [i, section] of sections.entries()) {
    const page = section.querySelector(".page"),
      panel = section.querySelector(".pan"),
      code = section.id
    if (code !== (i ? prefix + "-" + String(i).padStart(2, "0") : "p0") || Number(panel.dataset.page) !== i)
      throw Error("Unexpected card " + code)
    const figures = []
    async function convert(node) {
      if (node.nodeType === 3) return node.data
      const tag = node.localName
      if (tag === "img") {
        const match = /^data:image\/(png|jpeg);base64,([\w+/=]+)$/.exec(node.getAttribute("src"))
        if (!match) throw Error("Expected embedded PNG or JPEG")
        const bytes = Buffer.from(match[2], "base64"),
          id = hash(bytes)
        const { width, height, format } = await sharp(bytes).metadata()
        if (!width || !height || format !== match[1]) throw Error("Invalid image")
        images[id] = match[2]
        figures.push({
          id,
          width,
          height,
          label: node.alt || node.parentElement.textContent.trim() || panel.dataset.name,
        })
        return { figure: figures.length - 1 }
      }
      if (!allowed.has(tag)) throw Error("Unexpected element " + tag)
      const kind = node.className.replaceAll(" ", "-")
      const block = { tag, kind, children: [] }
      if (tag === "a") {
        const href = node.getAttribute("href")
        if (!href.startsWith("#") || !codes.includes(href.slice(1))) throw Error("Unknown link " + href)
        block.anchor = href.slice(1)
      }
      if (tag === "td" && node.colSpan > 1) block.colSpan = node.colSpan
      for (const child of node.childNodes) block.children.push(await convert(child))
      return block
    }
    const body = { tag: "div", kind: "body", children: [] }
    for (const node of page.children) {
      if (!node.matches(".run,.foot")) body.children.push(await convert(node))
    }
    pages.push({
      number: i + 1,
      code,
      title: panel.dataset.name,
      products: panel.dataset.num,
      group: page.querySelector(".run span").textContent.trim(),
      color: page.style.getPropertyValue("--g"),
      figures,
      body,
    })
  }
  if (pages.length !== count + 1 || pages.flatMap((p) => p.figures).length !== expectedImages)
    throw Error("Incomplete document " + id)
  catalog.push({ id, title: meta.document, edition: "П1", date: meta.built, count })
  writeFileSync(new URL(id + ".json", output), JSON.stringify({ source: hash(source), pages, images }) + "\n")
}
writeFileSync(new URL("catalog.json", output), JSON.stringify(catalog, null, 2) + "\n")
