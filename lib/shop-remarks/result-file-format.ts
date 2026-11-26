import type { ShopRemarkResultFileKind } from "@/types/shop-remarks"

export function matchesShopRemarkResultFileHeader(kind: ShopRemarkResultFileKind, bytes: Uint8Array): boolean {
  const header = new TextDecoder().decode(bytes)
  return kind === "drawing"
    ? /^%PDF-\d+\.\d/.test(header)
    : header.trimStart().startsWith("ISO-10303-21;")
}
