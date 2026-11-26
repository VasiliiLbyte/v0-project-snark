import { SHOP_REMARKS_PATH } from "@/types/shop-remarks"

export function shopRemarksHref(query: object, remarkId?: string | null): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value == null || value === "" || (key === "page" && value === 1) || (key === "scope" && value === "open")) continue
    params.set(key, String(value))
  }
  if (remarkId) params.set("remark", remarkId)
  const search = params.toString()
  return search ? `${SHOP_REMARKS_PATH}?${search}` : SHOP_REMARKS_PATH
}

export function formatShopRemarkDate(date: string | null): string {
  return date ? date.split("-").reverse().join(".") : "—"
}

const historyDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
})

export function formatShopRemarkEventDate(value: string): string {
  return historyDateFormatter.format(new Date(value))
}

export function remarkFormValue(form: FormData, field: string): string {
  const value = form.get(field)
  return typeof value === "string" ? value.trim() : ""
}

export type ShopRemarkRequestResult<T = { id: string; version: number; number?: number }> =
  | { ok: true; item: T }
  | { ok: false; status: number; message: string; issues?: { field: string; message: string }[] }

export async function submitRemarkRequest<T = { id: string; version: number; number?: number }>(
  path: string, method: "POST" | "PATCH", payload: object,
): Promise<ShopRemarkRequestResult<T>> {
  try {
    const response = await fetch(path, {
      method, headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    })
    const data = await response.json()
    if (response.ok) return { ok: true, item: data.item }
    return {
      ok: false, status: response.status,
      message: response.status === 401 ? "Войдите в портал повторно и откройте карточку" : data.error ?? "Не удалось сохранить замечание",
      issues: data.issues,
    }
  } catch {
    return { ok: false, status: 0, message: "Не удалось связаться с порталом. Повторите попытку" }
  }
}
