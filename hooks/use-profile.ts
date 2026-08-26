"use client"

import { useEffect, useState } from "react"
import type { CurrentUserResponse, ProfileData, ProfileUpdatePayload } from "@/types/portal"

export function useProfile(initialData?: ProfileData | null) {
  const [data, setData] = useState<ProfileData | null>(initialData ?? null)
  const [isLoading, setIsLoading] = useState(!initialData)
  const [error, setError] = useState<string | null>(null)

  const refetch = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/users/me", { method: "GET" })
      if (!response.ok) {
        throw new Error("API profile request failed")
      }
      const result = (await response.json()) as CurrentUserResponse
      setData(result.profile)
    } catch {
      setError("Не удалось загрузить профиль")
    } finally {
      setIsLoading(false)
    }
  }

  // Если сервер уже передал данные профиля (SSR), initial-фетч не нужен —
  // избегаем двойного запроса на mount. refetch() остаётся доступен для ручного обновления.
  useEffect(() => {
    if (!initialData) void refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const update = async (payload: ProfileUpdatePayload): Promise<boolean> => {
    setError(null)
    try {
      const response = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        throw new Error("API profile update failed")
      }
      const result = (await response.json()) as CurrentUserResponse
      setData(result.profile)
      return true
    } catch {
      setError("Не удалось обновить профиль")
      return false
    }
  }

  return { data, isLoading, error, refetch, update, applyProfile: setData }
}
