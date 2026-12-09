import { useLayoutEffect, type RefObject } from "react"

// A sticky button can still scroll its ancestor when a browser centres it.
// Pin the controls outside the scrolling flow, keeping their full space in the feed.
export function usePinnedToolbar(ref: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const bar = ref.current!
    const slot = bar.parentElement!
    const main = bar.closest("main")!
    function release() {
      bar.style.removeProperty("position")
      bar.style.removeProperty("left")
      bar.style.removeProperty("top")
      bar.style.removeProperty("width")
      slot.style.removeProperty("height")
    }
    function sync(resized = true) {
      const box = slot.getBoundingClientRect()
      const top = main.getBoundingClientRect().top
      if (box.top > top) {
        if (bar.style.position) release()
        return
      }
      if (!resized && bar.style.position === "fixed") return
      slot.style.height = bar.getBoundingClientRect().height + "px"
      bar.style.position = "fixed"
      bar.style.top = top + "px"
      bar.style.left = box.left + "px"
      bar.style.width = box.width + "px"
    }
    const scroll = () => sync(false)
    const resize = () => sync()
    const observer = new ResizeObserver(resize)
    for (const element of [bar, slot, main]) observer.observe(element)
    main.addEventListener("scroll", scroll, { passive: true })
    window.addEventListener("resize", resize)
    sync()
    return () => {
      observer.disconnect()
      main.removeEventListener("scroll", scroll)
      window.removeEventListener("resize", resize)
      release()
    }
  }, [ref])
}

export function position(toolbar: HTMLElement) {
  const main = toolbar.closest("main")!
  const sheets = main.querySelectorAll<HTMLElement>("article[data-sheet-number]")
  // Use the same reading line as #sheet-N, including the responsive scroll margin.
  const viewport = main.getBoundingClientRect()
  const margin = parseFloat(getComputedStyle(sheets[0]).scrollMarginTop) || 0
  const line = Math.max(viewport.top + margin, toolbar.getBoundingClientRect().bottom + 1)
  const last = sheets[sheets.length - 1]
  const atEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 1
  const sheet = atEnd ? last : (Array.from(sheets).find((el) => el.getBoundingClientRect().bottom > line) ?? last)
  // A row or illustration remains identifiable when the sheet reflows at another zoom.
  const blocks = sheet.querySelectorAll<HTMLElement>(
    "header, [data-block=zone], tr, [data-block=pic], [data-block=card], [data-block=ce], footer",
  )
  let anchor = sheet
  for (const block of blocks) {
    const rect = block.getBoundingClientRect()
    if (rect.top <= line && rect.bottom > line) anchor = block
  }
  const rect = anchor.getBoundingClientRect()
  return {
    page: Number(sheet.dataset.sheetNumber),
    anchor,
    top: rect.top - viewport.top,
    height: rect.height,
    fraction: Math.max(0, Math.min(1, (line - rect.top) / rect.height)),
    start: main.scrollTop === 0,
  }
}

export type Place = ReturnType<typeof position>

export function restore(toolbar: HTMLElement, place: Place) {
  const main = toolbar.closest("main")!
  if (place.start) {
    main.scrollTop = 0
    return
  }
  // A return button may have wrapped or disappeared in the same render.
  if (toolbar.style.position === "fixed")
    toolbar.parentElement!.style.height = toolbar.getBoundingClientRect().height + "px"
  const rect = place.anchor.getBoundingClientRect()
  const delta = rect.top - main.getBoundingClientRect().top - place.top + (rect.height - place.height) * place.fraction
  main.scrollTop += delta
}
