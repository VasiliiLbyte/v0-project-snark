"use client"

import Link from "next/link"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { changePasswordSchema, type ChangePasswordInput } from "@/lib/validators/auth"

export function ChangePasswordForm() {
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const { register, handleSubmit, formState } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema), defaultValues: { password: "", confirmation: "" },
  })

  const submit = handleSubmit(async (values) => {
    setSubmitError(null)
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      if (response.ok) {
        window.location.replace("/dashboard")
        return
      }
      const data = await response.json().catch(() => null) as { error?: string } | null
      setSubmitError(data?.error ?? "Не удалось сохранить пароль. Попробуйте ещё раз.")
      setExpired(response.status === 401)
    } catch {
      setSubmitError("Не удалось связаться с порталом. Попробуйте ещё раз.")
    }
  })

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="space-y-2">
        <Label htmlFor="new-password">Новый пароль</Label>
        <Input id="new-password" type="password" autoComplete="new-password" {...register("password")}
          aria-invalid={!!formState.errors.password} aria-describedby={formState.errors.password ? "new-password-error" : undefined} />
        {formState.errors.password && <p id="new-password-error" className="text-sm text-destructive">{formState.errors.password.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">Повторите новый пароль</Label>
        <Input id="confirm-password" type="password" autoComplete="new-password" {...register("confirmation")}
          aria-invalid={!!formState.errors.confirmation} aria-describedby={formState.errors.confirmation ? "confirm-password-error" : undefined} />
        {formState.errors.confirmation && <p id="confirm-password-error" className="text-sm text-destructive">{formState.errors.confirmation.message}</p>}
      </div>
      {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
      <Button type="submit" className="w-full" disabled={formState.isSubmitting || expired}>Сохранить пароль и войти</Button>
      <Link href="/login" className="block text-center text-sm text-primary underline underline-offset-4">Вернуться ко входу</Link>
    </form>
  )
}
