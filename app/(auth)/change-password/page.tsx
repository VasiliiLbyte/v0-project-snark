import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { BrandLogo } from "@/components/brand-logo"
import { ChangePasswordForm } from "@/components/auth/change-password-form"
import { Card } from "@/components/ui/card"
import { PASSWORD_SETUP_COOKIE, verifyPasswordSetupToken } from "@/lib/auth/tokens"
import { MIN_PASSWORD_LENGTH } from "@/lib/validators/auth"

export const metadata = { title: "Смена временного пароля" }

export default async function ChangePasswordPage() {
  const cookieStore = await cookies()
  if (!verifyPasswordSetupToken(cookieStore.get(PASSWORD_SETUP_COOKIE)?.value)) redirect("/login")

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md gap-4 p-6">
        <div className="flex justify-center"><BrandLogo variant="on-light" size="md" /></div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-card-foreground">Смените временный пароль</h1>
          <p className="text-sm text-muted-foreground">Придумайте пароль из {MIN_PASSWORD_LENGTH} или более символов, чтобы войти на портал.</p>
        </div>
        <ChangePasswordForm />
      </Card>
    </main>
  )
}
