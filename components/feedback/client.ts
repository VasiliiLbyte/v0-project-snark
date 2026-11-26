import type { FeedbackFileKind, FeedbackKind } from "@/types/feedback"

export async function feedbackRequest<T>(url: string, method: "POST" | "PATCH", payload: unknown): Promise<T> {
  const fallback = "Не удалось выполнить действие. Повторите попытку."
  const response = await fetch(url, {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  }).catch(() => null)
  if (!response) throw new Error(fallback)
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.issues?.[0]?.message ?? body?.error ?? fallback)
  }
  if (!body?.item) throw new Error(fallback)
  return body.item
}

export async function submitFeedback(input: {
  requestId: string; kind: FeedbackKind; description: string; pagePath: string;
  images: { kind: FeedbackFileKind; blob: Blob }[];
}) {
  const { images, ...fields } = input
  const files = []
  for (const { kind, blob } of images) {
    const { id, uploadUrl } = await feedbackRequest<{ id: string; uploadUrl: string }>(
      "/api/feedback/uploads/presign", "POST",
      { requestId: fields.requestId, kind, contentType: blob.type, sizeBytes: blob.size },
    )
    const uploaded = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": blob.type }, body: blob })
      .catch(() => null)
    if (!uploaded?.ok) throw new Error("Не удалось загрузить изображение. Повторите попытку или уберите файл.")
    files.push({ id, kind })
  }

  return feedbackRequest<{ id: string; number: number }>("/api/feedback", "POST", { ...fields, files })
}
