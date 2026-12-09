import Image from "next/image"
import { useState } from "react"
import { useAuth } from "@/hooks/use-auth"
import { useDocument } from "./document-context"
import { type Figure } from "@/lib/contact-network/model"

// Несколько рисунков могут одновременно попасть в область просмотра после истечения сессии.
let refreshing: Promise<boolean> | undefined
export function Illustration({ image }: { image: Figure }) {
  const album = useDocument()
  const { refresh } = useAuth()
  const [attempt, set] = useState(0)
  async function retry() {
    if (attempt !== 0) {
      set(2)
      return
    }
    try {
      refreshing ??= refresh().finally(() => {
        refreshing = undefined
      })
      set((await refreshing) ? 1 : 2)
    } catch {
      set(2)
    }
  }
  if (attempt === 2) return <span role="alert">Рисунок недоступен. Обновите страницу.</span>
  return (
    <Image
      unoptimized
      draggable={false}
      src={album.api + "/images/" + image.id + (attempt ? "?retry=1" : "")}
      alt={image.label}
      width={image.width}
      height={image.height}
      className="block h-auto w-full"
      onError={() => void retry()}
    />
  )
}
