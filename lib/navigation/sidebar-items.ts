import { isVisiblePortalLink, WORKSPACE_LABEL, WORKSPACE_PATH, WORKSPACE_SHORT_LABEL } from "@/lib/navigation/sections"
import { mapSidebarItems } from "@/lib/mappers/portal"
import type { SidebarItem } from "@/types/portal"

/**
 * Статическая конфигурация навигации портала.
 * Вынесена из mock-репозитория в рамках Фазы 1 аудита (2026-08-25):
 * drizzle-слой не должен делегировать в mock; навигация — это конфиг, не данные БД.
 * И mock, и реальный репозиторий используют этот модуль.
 */
const NAV_ITEMS: SidebarItem[] = [
  { id: "dashboard", label: "Главная", icon: "LayoutDashboard", description: "Дашборд", href: "/dashboard" },
  { id: "workspace", label: WORKSPACE_LABEL, icon: "BriefcaseBusiness", href: WORKSPACE_PATH, keywords: [WORKSPACE_SHORT_LABEL] },
  { id: "news", label: "Новости", icon: "Newspaper", description: "Лента новостей", href: "/news" },
  { id: "contacts", label: "Сотрудники", icon: "Users", description: "Справочник", href: "/contacts" },
  { id: "structure", label: "Структура", icon: "Building2", description: "Оргструктура", href: "/structure" },
  { id: "documents", label: "Документы", icon: "FileText", description: "Нормативная база", href: "/documents" },
  { id: "protocols", label: "Протоколы", icon: "Mic", description: "Аудио → текст → протокол", href: "/protocols" },
  { id: "tasks", label: "Задачи", icon: "CheckSquare", description: "Таск-менеджер", href: "/tasks" },
  { id: "chat", label: "Чат", icon: "MessageSquare", description: "Внутренняя переписка", href: "/chat" },
  { id: "profile", label: "Мой профиль", icon: "User", description: "Личный кабинет", href: "/profile" },
  {
    id: "admin",
    label: "Админ-панель",
    icon: "ShieldCheck",
    description: "Управление доступом",
    href: "/admin",
    roles: ["admin", "hr_manager"],
  },
]

export async function resolveSidebarItems(): Promise<SidebarItem[]> {
  return mapSidebarItems(NAV_ITEMS.filter(({ href }) => isVisiblePortalLink(href)))
}
