import type { Review } from "@/lib/contact-network/model"
import { reviewRefresh } from "./review-refresh"
import { useCallback, useEffect, useRef, useState } from "react"
import { useAuth } from "@/hooks/use-auth"

export function usePortalResponse() {
  const { refresh } = useAuth()
  return useCallback(
    async (url: string, method = "GET", body?: unknown) => {
      const send = () =>
        fetch(url, {
          method,
          cache: "no-store",
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: JSON.stringify(body),
        })
      let result = await send()
      if (result.status === 401 && (await refresh())) result = await send()
      if (!result.ok) {
        const data = await result.json()
        throw new Error(data.error || "Запрос отклонён")
      }
      return result
    },
    [refresh],
  )
}
export function useRequest() {
  const request = usePortalResponse()
  return useCallback(
    async <T>(url: string, method = "GET", body?: unknown): Promise<T> => (await request(url, method, body)).json(),
    [request],
  )
}
export const failure = (e: unknown) =>
  e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
    ? e.message
    : "Не удалось связаться с порталом. Повторите попытку."

export function useReview(api: string) {
  const [review, setReview] = useState<Review | null>(null)
  const [error, report] = useState("")
  const [opening, setOpening] = useState(false)
  const request = useRequest()
  const reload = useRef<(() => void) | null>(null)
  useEffect(() => {
    let generation = 0
    const refresh = reviewRefresh(async () => {
      const id = ++generation
      try {
        const result = await request<Review>(api)
        if (id === generation) {
          setReview(result)
          report("")
          setOpening(false)
        }
      } catch (e) {
        if (id === generation) {
          setReview(null)
          report(failure(e))
          setOpening(false)
        }
      }
    })
    reload.current = refresh.now
    refresh.now()
    window.addEventListener("focus", refresh.resume)
    window.addEventListener("pageshow", refresh.resume)
    return () => {
      generation++
      reload.current = null
      refresh.cancel()
      window.removeEventListener("focus", refresh.resume)
      window.removeEventListener("pageshow", refresh.resume)
    }
  }, [request, api])

  const refresh = useCallback((opening = false) => {
    if (opening) setOpening(true)
    reload.current?.()
  }, [])
  return { review, error, opening, refresh }
}
