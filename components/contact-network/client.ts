import { useCallback } from "react"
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
