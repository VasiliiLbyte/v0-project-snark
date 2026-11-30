import { DESIGN_TASK_FILE_CONTENT_TYPE, DESIGN_TASK_MAX_FILE_BYTES, DESIGN_TASK_MAX_FILES, DESIGN_TASKS_PATH, type DesignTaskScope, type DesignTaskView } from "@/types/design-tasks"

export class DesignTaskRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function requestDesignTask<T>(path: string, method: "POST" | "PATCH" | "PUT", body: object): Promise<T> {
  const response = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new DesignTaskRequestError(result?.error ?? "Не удалось сохранить. Повторите попытку", response.status)
  return result as T
}

export function designTaskErrorMessage(error: unknown): string {
  return error instanceof DesignTaskRequestError ? error.message : "Не удалось связаться с порталом. Повторите попытку"
}

export async function uploadDesignTaskFiles(files: File[], scope: { requestId: string; taskId?: string; version?: number }) {
  if (files.length > DESIGN_TASK_MAX_FILES) throw new DesignTaskRequestError("Добавьте не более 20 файлов за раз", 400)
  if (files.some((file) => file.size < 1 || file.size > DESIGN_TASK_MAX_FILE_BYTES)) {
    throw new DesignTaskRequestError("Допустимый размер файла от 1 байта до 50 МБ", 400)
  }
  const uploaded: { name: string; uploadId: string }[] = []
  for (const file of files) {
    const { uploadId, url } = await requestDesignTask<{ uploadId: string; url: string }>("/api/design-tasks/uploads", "POST", { ...scope, size: file.size })
    const result = await fetch(url, { method: "PUT", headers: { "content-type": DESIGN_TASK_FILE_CONTENT_TYPE }, body: file })
    if (!result.ok) throw new DesignTaskRequestError(`Не удалось загрузить файл «${file.name}»`, result.status)
    uploaded.push({ uploadId, name: file.name })
  }
  return uploaded
}

export function designTasksHref(view: DesignTaskView, scope: DesignTaskScope, page = 1, taskId?: string): string {
  const params = new URLSearchParams()
  if (view !== "queue") params.set("view", view)
  if (scope === "mine") params.set("scope", scope)
  if (page > 1) params.set("page", String(page))
  if (taskId) params.set("task", taskId)
  const query = params.toString()
  return query ? `${DESIGN_TASKS_PATH}?${query}` : DESIGN_TASKS_PATH
}
