import "server-only"
import data from "./pages.json"
import type { Sheet } from "./model"

export const pages = data.pages as Sheet[]
