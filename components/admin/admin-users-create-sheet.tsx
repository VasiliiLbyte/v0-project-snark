"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { USER_ROLES, USER_ROLE_LABELS } from "@/lib/auth/roles"
import { adminPortalUserCreatedResponseSchema } from "@/lib/validators/portal"
import type { UserRole } from "@/types/auth"
import type { AdminDepartmentItem } from "@/types/portal"

const emptyForm = {
  firstName: "",
  lastName: "",
  middleName: "",
  email: "",
  role: "department_head" as UserRole,
  departmentId: "",
}

interface Credentials {
  login: string
  temporaryPassword: string
}

export function AdminUsersCreateSheet(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  departments: AdminDepartmentItem[]
  onCreated: () => Promise<void>
}) {
  const [form, setForm] = useState(emptyForm)
  const [credentials, setCredentials] = useState<Credentials | null>(null)
  const [copyResult, setCopyResult] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setForm(emptyForm)
    setError(null)
    setCredentials(null)
    setCopyResult("")
    props.onOpenChange(false)
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, departmentId: form.departmentId || null }),
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data?.error ?? "Не удалось создать пользователя")
        return
      }
      setCredentials(adminPortalUserCreatedResponseSchema.parse(data).credentials)
      await props.onCreated()
    } catch {
      setError("Не удалось получить ответ портала. Проверьте список пользователей.")
    } finally {
      setSaving(false)
    }
  }

  const copyCredentials = async () => {
    if (!credentials) return
    try {
      await navigator.clipboard.writeText(`Логин: ${credentials.login}\nВременный пароль: ${credentials.temporaryPassword}`)
      setCopyResult("Данные скопированы")
    } catch {
      setCopyResult("Выделите логин и пароль, чтобы скопировать их вручную.")
    }
  }

  return (
    <Sheet open={props.open} onOpenChange={(open) => { if (!open && !saving) close() }}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{credentials ? "Учётная запись создана" : "Создать пользователя"}</SheetTitle>
          <SheetDescription>
            {credentials
              ? "Передайте логин и временный пароль пользователю. После закрытия окна временный пароль будет скрыт."
              : "Временный пароль появится после создания учётной записи."}
          </SheetDescription>
        </SheetHeader>
        {credentials ? (
          <>
            <dl className="space-y-4 px-4 pb-4 pt-2">
              <div>
                <dt className="text-sm font-medium">Логин</dt>
                <dd className="break-all select-all">{credentials.login}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium">Временный пароль</dt>
                <dd className="break-all font-mono select-all">{credentials.temporaryPassword}</dd>
              </div>
            </dl>
            <p role="status" className="flex-1 px-4 pb-4 text-sm text-muted-foreground">{copyResult}</p>
            <SheetFooter className="border-t">
              <Button type="button" variant="outline" disabled={saving} onClick={close}>Закрыть</Button>
              <Button type="button" onClick={copyCredentials}>Скопировать данные</Button>
            </SheetFooter>
          </>
        ) : (
          <form className="flex flex-1 flex-col" onSubmit={submit}>
            <div className="flex-1 space-y-4 px-4 pb-4 pt-2">
              <div className="space-y-2">
                <Label htmlFor="create-firstName">Имя</Label>
                <Input id="create-firstName" required maxLength={100} value={form.firstName}
                  onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-lastName">Фамилия</Label>
                <Input id="create-lastName" required maxLength={100} value={form.lastName}
                  onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-middleName">Отчество</Label>
                <Input id="create-middleName" required maxLength={100} autoComplete="additional-name" value={form.middleName}
                  onChange={(event) => setForm({ ...form, middleName: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-email">Рабочий email (логин)</Label>
                <Input id="create-email" type="email" required autoComplete="off" value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-role">Роль</Label>
                <Select value={form.role} onValueChange={(role) => setForm({ ...form, role: role as UserRole })}>
                  <SelectTrigger id="create-role"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {USER_ROLES.map((role) => <SelectItem key={role} value={role}>{USER_ROLE_LABELS[role]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-dept">Подразделение</Label>
                <Select value={form.departmentId || "__none__"}
                  onValueChange={(departmentId) => setForm({ ...form, departmentId: departmentId === "__none__" ? "" : departmentId })}>
                  <SelectTrigger id="create-dept"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Не выбрано</SelectItem>
                    {props.departments.map((department) => (
                      <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </div>
            <SheetFooter className="border-t">
              <Button type="button" variant="outline" onClick={close} disabled={saving}>Отмена</Button>
              <Button type="submit" disabled={saving}>{saving ? "Создаём…" : "Создать"}</Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  )
}
