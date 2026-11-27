import type { UserRole } from "@/types/auth"

export const USER_ROLES = ["admin", "department_head"] as const satisfies readonly UserRole[]

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Администратор",
  department_head: "Руководитель отдела",
}

export function accessTokenRole(role: unknown): UserRole | null {
  if (role === "admin" || role === "department_head") return role
  // Access-токены, выданные до миграции ролей, продолжают работать до истечения.
  if (role === "hr_manager" || role === "employee") return "department_head"
  return null
}
