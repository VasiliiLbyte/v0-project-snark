export const SHOP_REMARK_STATUSES = ["new", "assigned", "in_progress", "resolved", "rejected"] as const
export type ShopRemarkStatus = (typeof SHOP_REMARK_STATUSES)[number]
export const SHOP_REMARK_TIME_PATTERN = "([01][0-9]|2[0-3]):[0-5][0-9]"

export const SHOP_REMARK_OPEN_STATUSES = ["new", "assigned", "in_progress"] as const
export const SHOP_REMARK_STATUS_LABEL: Record<ShopRemarkStatus, string> = {
  new: "Новое",
  assigned: "Назначено",
  in_progress: "В работе",
  resolved: "Отработано",
  rejected: "Отклонено",
}

export const SHOP_REMARK_CATEGORIES = [
  "automation", "printing", "technology", "metal_usage", "stamping_tool", "stamping_order",
  "routing", "safety", "engineering_documents", "fixtures", "article_change", "error_proofing", "other",
  "cost_reduction", "manufacturability", "engineering_documents_update", "engineering_documents_development",
] as const
export type ShopRemarkCategory = (typeof SHOP_REMARK_CATEGORIES)[number]

export const SHOP_REMARK_CATEGORY_LABEL: Record<ShopRemarkCategory, string> = {
  automation: "Автоматизация",
  printing: "Печать заданий",
  technology: "Технология",
  metal_usage: "Расход металла",
  stamping_tool: "Штамповочный инструмент",
  stamping_order: "Порядок штамповки",
  routing: "Маршрут",
  safety: "Безопасность",
  engineering_documents: "Ошибка в КД",
  fixtures: "Оснастка",
  article_change: "Создание или изменение артикула",
  error_proofing: "Защита от ошибок",
  other: "Прочее",
  cost_reduction: "Снижение себестоимости",
  manufacturability: "Повышение технологичности",
  engineering_documents_update: "Обновление КД (выпуск в новом формате)",
  engineering_documents_development: "Разработка новой КД",
}

export const SHOP_REMARK_NO_DEPARTMENT_LABEL = "Без подразделения"

export type ShopRemarkRole = "master" | "coordinator" | "technologist"
export type ShopRemarkAction = "edit" | "assign" | "change_due" | "start" | "resolve" | "reject" | "handoff"
export type ShopRemarkEventKind = ShopRemarkAction | "create" | "reassign"

export const SHOP_REMARK_RESULT_FILE_KINDS = ["drawing", "model"] as const
export type ShopRemarkResultFileKind = (typeof SHOP_REMARK_RESULT_FILE_KINDS)[number]
export const SHOP_REMARK_RESULT_FILE_MAX_BYTES = 50 * 1024 * 1024
export const SHOP_REMARK_FILE_STAGES = ["registration", "result"] as const
export type ShopRemarkFileStage = (typeof SHOP_REMARK_FILE_STAGES)[number]

export const SHOP_REMARK_RESULT_FILE_FORMATS: Record<ShopRemarkResultFileKind, {
  label: string
  mediaTypes: Record<string, string>
}> = {
  drawing: { label: "КД", mediaTypes: { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" } },
  model: { label: "3D-модель", mediaTypes: { step: "model/step", stp: "model/step" } },
}

export function shopRemarkFileType(kind: ShopRemarkResultFileKind, fileName: string) {
  const { mediaTypes } = SHOP_REMARK_RESULT_FILE_FORMATS[kind]
  const extension = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase()
  return fileName.includes(".") && Object.hasOwn(mediaTypes, extension) ? mediaTypes[extension] : null
}

export interface ShopRemarkFileInfo {
  kind: ShopRemarkResultFileKind
  fileName: string
  revision: string
}

export interface ShopRemarkFile extends ShopRemarkFileInfo {
  id: string
  sizeBytes: number
}

export interface ShopRemarkEventDetails {
  assignee?: string
  previousAssignee?: string | null
  assigneeDepartment?: string
  previousAssigneeDepartment?: string | null
  plannedDate?: string
  previousPlannedDate?: string | null
  reason?: string
  actualDate?: string
  registrationFiles?: ShopRemarkFileInfo[]
  resultFiles?: ShopRemarkFileInfo[]
  handoffDate?: string
  previousHandoffDate?: string | null
  noticeNumber?: string | null
  previousNoticeNumber?: string | null
}

export interface ShopRemarkHistoryItem {
  id: string
  kind: ShopRemarkEventKind
  actorName: string
  createdAt: string
  details: ShopRemarkEventDetails | null
}

export interface ShopRemarkSummary {
  id: string
  number: number
  article: string
  launch: string | null
  description: string
  category: ShopRemarkCategory
  receivedDate: string
  receivedTime: string | null
  status: ShopRemarkStatus
  assigneeName: string | null
  plannedDate: string | null
  actualDate: string | null
  isOverdue: boolean
  wasLate: boolean
}

export interface ShopRemarkDetail extends ShopRemarkSummary {
  version: number
  departmentName: string
  registeredByName: string
  reporter: string | null
  decision: string | null
  assigneeId: string | null
  assigneeDepartmentId: string | null
  assigneeDepartmentName: string | null
  resolution: string | null
  registrationFiles: ShopRemarkFile[]
  resultFiles: ShopRemarkFile[]
  rejectionReason: string | null
  handoffDate: string | null
  noticeNumber: string | null
  actions: ShopRemarkAction[]
  history: ShopRemarkHistoryItem[]
}

export interface ShopRemarkTechnologist {
  id: string
  name: string
  departmentId: string | null
}

export interface ShopRemarkDepartment {
  id: string
  name: string
  parentName: string | null
}

export interface ShopRemarkList {
  items: ShopRemarkSummary[]
  total: number
  page: number
  pageSize: number
  technologists: ShopRemarkTechnologist[]
}

export const SHOP_REMARK_SCOPES = ["open", "new", "in_progress", "overdue", "all"] as const
export type ShopRemarkScope = (typeof SHOP_REMARK_SCOPES)[number]

export const SHOP_REMARKS_PATH = "/workspace/shop-remarks"
export const SHOP_REMARK_NOTIFICATION_ENTITY = "shop_remark"
