import { createContext, useContext } from "react"
import { album, type DocumentInfo } from "@/lib/contact-network/model"

export const DocumentContext = createContext<DocumentInfo>(album)
export const useDocument = () => useContext(DocumentContext)
