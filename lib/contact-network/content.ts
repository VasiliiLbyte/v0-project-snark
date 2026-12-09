import "server-only"
import data from "./pages.json"
import images from "./images.json"
import galvanic from "./problems/galvanic.json"
import loads from "./problems/loads.json"
import assembly from "./problems/assembly.json"
import { AuthError } from "@/lib/auth/request-auth"
import { album, findDocument, type Sheet } from "./model"
import { compactSheet } from "./search"

const sources: Record<string, { pages: Sheet[]; images: Record<string, string> }> = {
  [album.id]: { pages: (data.pages as (Sheet & { search: string })[]).map(compactSheet), images },
  galvanic,
  loads,
  assembly,
}
export function content(id: string) {
  const doc = findDocument(id)
  if (!doc) throw new AuthError("Документ не найден", 404, "NOT_FOUND")
  return { doc, ...sources[doc.id] }
}
export type DocumentContent = ReturnType<typeof content>
