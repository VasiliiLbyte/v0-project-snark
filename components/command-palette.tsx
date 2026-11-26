"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  BriefcaseBusiness,
  Building2,
  CheckSquare,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  MessageSquare,
  Mic,
  Newspaper,
  Search,
  ShieldCheck,
  User,
  Users,
} from "lucide-react"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { isVisiblePortalLink } from "@/lib/navigation/sections"
import type { SidebarItem } from "@/types/portal"
import type { UserRole } from "@/types/auth"

const iconMap: Record<string, LucideIcon> = {
  BriefcaseBusiness,
  LayoutDashboard,
  Newspaper,
  Users,
  Building2,
  FileText,
  Mic,
  CheckSquare,
  MessageSquare,
  User,
  ShieldCheck,
}

interface QuickAction {
  label: string
  href: string
  icon: LucideIcon
}

const QUICK_ACTIONS = ([
  { label: "Новая задача", href: "/tasks?create=1", icon: CheckSquare },
  { label: "Мои задачи", href: "/tasks?scope=mine", icon: CheckSquare },
  { label: "Новая заявка в поддержку", href: "/support", icon: FileText },
  { label: "Запросить отпуск", href: "/profile", icon: User },
] satisfies QuickAction[]).filter(({ href }) => isVisiblePortalLink(href))

interface CommandPaletteProps {
  items: SidebarItem[]
  role?: UserRole | null
}

export function CommandPalette({ items, role }: CommandPaletteProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  // D-1: та же роль-фильтрация, что и в сайдбаре — иначе employee видит «Админ-панель».
  const visibleItems = items.filter(
    (item) => !item.roles || (role ? item.roles.includes(role) : false)
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    const onOpenEvent = () => setOpen(true)
    document.addEventListener("keydown", onKeyDown)
    window.addEventListener("open-command-palette", onOpenEvent)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("open-command-palette", onOpenEvent)
    }
  }, [])

  const go = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Куда перейти или что сделать?" />
      <CommandList>
        <CommandEmpty>Ничего не найдено.</CommandEmpty>
        <CommandGroup heading="Разделы">
          {visibleItems.map((item) => {
            const Icon = iconMap[item.icon] ?? Search
            return (
              <CommandItem
                key={item.id}
                value={`${item.label} ${item.description ?? ""}`}
                keywords={item.keywords}
                onSelect={() => go(item.href)}
              >
                <Icon className="mr-2 h-4 w-4" />
                <span>{item.label}</span>
                {item.description ? (
                  <span className="ml-2 text-xs text-muted-foreground">{item.description}</span>
                ) : null}
              </CommandItem>
            )
          })}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Быстрые действия">
          {QUICK_ACTIONS.map((action) => (
            <CommandItem key={action.href} value={action.label} onSelect={() => go(action.href)}>
              <action.icon className="mr-2 h-4 w-4" />
              <span>{action.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      <div className="flex items-center justify-end gap-1 border-t px-3 py-2 text-[11px] text-muted-foreground">
        <span>Открыть палитру</span>
        <CommandShortcut>⌘K</CommandShortcut>
      </div>
    </CommandDialog>
  )
}
