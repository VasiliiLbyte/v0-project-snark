import { feedbackImageMaxBytes, feedbackImageMaxPixels } from "@/types/feedback"

export async function captureFeedbackViewport(root: HTMLElement) {
  const { toCanvas, getFontEmbedCSS } = await import("html-to-image")
  await document.fonts.ready

  const width = root.clientWidth
  const height = root.clientHeight
  if (!width || !height) throw new Error("Страница недоступна")

  const fonts = await getFontEmbedCSS(root).catch(() => "")
  const scrollRules: string[] = []
  const marked: HTMLElement[] = []
  const attribute = "data-feedback-capture-scroll"

  // DOM serialization omits scroll offsets. Apply them only to the copy.
  for (const node of root.querySelectorAll<HTMLElement>("*")) {
    if (!(node instanceof HTMLElement) || (!node.scrollTop && !node.scrollLeft)) continue
    const index = marked.length
    marked.push(node)
    node.setAttribute(attribute, String(index))
    const selector = `[${attribute}="${index}"]`
    scrollRules.push(`${selector}{overflow:clip!important}${selector} > *{translate:${-node.scrollLeft}px ${-node.scrollTop}px!important}`)
  }

  try {
    return await toCanvas(root, {
      width, height,
      pixelRatio: Math.min(2, Math.sqrt(feedbackImageMaxPixels / (width * height))),
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      fontEmbedCSS: [fonts, ...scrollRules].join("\n"),
      filter: (node) => !(node instanceof Element) || !node.matches(
        "[data-feedback-private], input[type=password], [data-slot=dialog-overlay], [data-slot=dialog-content]",
      ),
    })
  } finally {
    for (const node of marked) node.removeAttribute(attribute)
  }
}

export async function feedbackCanvasBlob(canvas: HTMLCanvasElement) {
  const encode = (type: string, quality?: number) => new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, type, quality)
  })
  const png = await encode("image/png")
  if (png && png.size <= feedbackImageMaxBytes) return png
  const jpeg = await encode("image/jpeg", 0.85)
  if (jpeg && jpeg.size <= feedbackImageMaxBytes) return jpeg
  throw new Error("Снимок превышает 8 МБ. Переснимите экран или приложите другой файл.")
}
