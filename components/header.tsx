"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Menu, LogOut, Search } from "lucide-react"
import { EmployeeAvatar } from "@/components/employees/employee-avatar"
import type { CurrentUserResponse } from "@/types/portal"
import { BrandLogo } from "@/components/brand-logo"
import { FeedbackButton } from "@/components/feedback/feedback-button"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { useAuth } from "@/hooks/use-auth"

function HeaderAvatar({ name, initials }: { name: string; initials: string }) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    function onSaved(event: Event) {
      controller.abort()
      setUrl((event as CustomEvent<string | null>).detail)
    }
    window.addEventListener("profile-avatar-saved", onSaved)
    void fetch("/api/users/me", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return
        const { profile } = await response.json() as CurrentUserResponse
        if (!controller.signal.aborted) setUrl(profile.avatarUrl ?? null)
      })
      .catch(() => { /* Keep initials when the profile is unavailable. */ })
    return () => {
      controller.abort()
      window.removeEventListener("profile-avatar-saved", onSaved)
    }
  }, [])

  return <EmployeeAvatar name={name} initials={initials} avatarUrl={url} className="size-8 shrink-0 bg-white text-xs text-primary" />
}

interface HeaderProps {
  onMenuClick?: () => void
}

export function Header({ onMenuClick }: HeaderProps) {
  const router = useRouter()
  const { user, logout } = useAuth()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      await logout()
    } finally {
      router.replace("/login")
      router.refresh()
      setIsLoggingOut(false)
    }
  }

  const fullName = user
    ? `${user.firstName} ${user.lastName}`.trim()
    : "..."

  return (
    <header className="sticky top-0 z-50 h-16 bg-primary">
      <div className="flex h-full items-center justify-between px-4 md:px-6">
        {/* Left: Logo and mobile menu */}
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="rounded-lg p-2 text-primary-foreground hover:bg-secondary md:hidden"
            aria-label="Открыть меню"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href="/dashboard"
            className="flex items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            aria-label="На главную — ПКФ Снарк"
          >
            <BrandLogo variant="on-dark" size="md" priority />
            <div className="hidden md:block">
              <p className="text-lg font-bold text-white">СНАРК</p>
              <p className="text-xs text-white/70">Корпоративный портал</p>
            </div>
          </Link>
        </div>

        {/* Right: search (⌘K) + notifications + user profile + logout */}
        <div className="flex items-center gap-1 md:gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
            aria-label="Поиск и быстрые действия"
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white md:px-3"
          >
            <Search className="h-5 w-5" />
            <span className="hidden text-sm text-white/70 lg:inline">Поиск</span>
            <kbd className="hidden rounded border border-white/30 px-1.5 py-0.5 text-[10px] font-medium text-white/70 lg:inline">
              ⌘K
            </kbd>
          </button>

          {user && <FeedbackButton />}
          <NotificationBell />

          <div className="flex items-center gap-2 md:gap-3">
            {user && <HeaderAvatar key={user.id} name={fullName} initials={user.firstName.slice(0, 1) + user.lastName.slice(0, 1)} />}
            <span className="hidden max-w-[12rem] truncate text-sm font-medium text-white md:block">
              {fullName}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            aria-label="Выйти из аккаунта"
            className="flex items-center gap-2 rounded-lg p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut className="h-5 w-5" />
            <span className="hidden text-sm font-medium md:inline">
              {isLoggingOut ? "Выход..." : "Выйти"}
            </span>
          </button>
        </div>
      </div>
    </header>
  )
}
