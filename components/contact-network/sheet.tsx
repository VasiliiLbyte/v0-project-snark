import { createElement, Fragment, type ReactNode } from "react"
import { Illustration } from "./illustration"
import { ZoomIn } from "lucide-react"
import { type Sheet, type Block, type Point, type Remark } from "@/lib/contact-network/model"
import styles from "./sheet.module.css"

export function Pin({ point, selected = false }: { point: Point; selected?: boolean }) {
  return (
    <span
      aria-hidden
      data-feedback-private
      data-pin={selected ? "selected" : "mark"}
      className={
        "pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ring-2 " +
        (selected ? "bg-orange-500 ring-orange-700" : "bg-blue-700 ring-blue-900")
      }
      style={{ left: point.x * 100 + "%", top: point.y * 100 + "%" }}
    />
  )
}
export function Content({
  page,
  items,
  open,
  selection,
}: {
  page: Sheet
  items: Remark[]
  open: (figure: number) => void
  selection?: ReactNode
}) {
  function render(block: Block): ReactNode {
    if (typeof block === "string") return block
    if ("figure" in block) {
      const image = page.figures[block.figure]
      return (
        <button
          type="button"
          aria-label={"Увеличить рисунок · " + image.label}
          onClick={() => open(block.figure)}
          className="relative mx-auto block w-full cursor-zoom-in rounded-lg bg-white hover:ring-2 hover:ring-accent"
        >
          <span
            className="relative mx-auto block"
            style={{ maxWidth: Math.min(760, (420 * image.width) / image.height) }}
          >
            <Illustration image={image} />
            {items.map((r) => (r.point?.figure === block.figure ? <Pin key={r.id} point={r.point} /> : null))}
          </span>
          <ZoomIn className="absolute right-1 top-1 size-7 rounded bg-white p-1 text-primary shadow" aria-hidden />
        </button>
      )
    }
    const children = block.children.map((c, i) => (
      <Fragment key={i}>
        {render(c)}
        {block === page.body && i === 0 && selection}
      </Fragment>
    ))
    const props = { "data-block": block.kind || undefined }
    if (block.anchor) return <a href={"#" + block.anchor}>{children}</a>
    if (block.tag === "td" && block.colSpan) return <td colSpan={block.colSpan}>{children}</td>
    if (block.to)
      return (
        <a {...props} href={"#sheet-" + block.to}>
          {children}
        </a>
      )
    const tag = block.tag === "h1" ? (page.code === "p0" ? "h1" : "h2") : block.tag === "h2" ? "h3" : block.tag
    if (block.kind === "c2") return <h1 {...props}>{children}</h1>
    if (tag === "br") return <br />
    const element = createElement(tag, props, children)
    return tag === "table" ? <div className="max-w-full overflow-x-auto">{element}</div> : element
  }
  return <div className={styles.sheet}>{render(page.body)}</div>
}
