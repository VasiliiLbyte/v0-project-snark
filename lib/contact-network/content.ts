import "server-only"
import data from "./pages.json"
import type { Sheet } from "./model"
import { compactSheet } from "./search"

export const pages = (data.pages as (Sheet & { search: string })[]).map(compactSheet)
