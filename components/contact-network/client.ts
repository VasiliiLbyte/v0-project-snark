import { useCallback } from "react"
import { useAuth } from "@/hooks/use-auth"

export function useRequest() {
  const { refresh } = useAuth()
  return useCallback(
    async <T>(url: string, method = "GET", body?: unknown): Promise<T> => {
      const send = () =>
        fetch(url, {
          method,
          cache: "no-store",
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: JSON.stringify(body),
        })
      let result = await send()
      if (result.status === 401 && (await refresh())) result = await send()
      const data = await result.json()
      if (!result.ok) throw new Error(data.error || "Запрос отклонён")
      return data
    },
    [refresh],
  )
}
export const failure = (e: unknown) =>
  e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
    ? e.message
    : "Не удалось связаться с порталом. Повторите попытку."
