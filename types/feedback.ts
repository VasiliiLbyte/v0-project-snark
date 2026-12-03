export const feedbackKinds = ["bug", "inconvenient", "idea", "question"] as const
export const feedbackStatuses = ["new", "accepted", "in_work", "done", "wontfix", "duplicate"] as const
export const feedbackFileKinds = ["screenshot", "upload"] as const
export const feedbackImageTypes = ["image/png", "image/jpeg"] as const
export const feedbackImageMaxBytes = 8 * 1024 * 1024
export const feedbackImageMaxPixels = 20_000_000
export const feedbackDescriptionMax = 8000

export type FeedbackKind = (typeof feedbackKinds)[number]
export type FeedbackStatus = (typeof feedbackStatuses)[number]
export type FeedbackFileKind = (typeof feedbackFileKinds)[number]
export type FeedbackImageType = (typeof feedbackImageTypes)[number]

export interface FeedbackPreviewItem {
  id: string
  number: number
  kind: FeedbackKind
  description: string
  status: FeedbackStatus
  createdAt: Date
}

export const feedbackKindLabels: Record<FeedbackKind, string> = {
  bug: "Ошибка", inconvenient: "Неудобно", idea: "Предложение", question: "Вопрос",
}

export const feedbackStatusLabels: Record<FeedbackStatus, string> = {
  new: "Новое", accepted: "Принято", in_work: "В работе", done: "Сделано",
  wontfix: "Не будем делать", duplicate: "Дубль",
}

export const feedbackFileLabels: Record<FeedbackFileKind, string> = {
  screenshot: "Снимок экрана", upload: "Файл с устройства",
}
