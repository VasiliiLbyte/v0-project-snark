"use client"

import { useState } from "react"
import { CommandPalette } from "@/components/command-palette"
import { FeedbackDialog } from "@/components/feedback/feedback-button"
import { PortalActivity } from "@/components/employees/portal-activity"
import { Header } from "@/components/header"
import { QuickToolsProvider } from "@/components/quick-tools/quick-tools-provider"
import { QuickToolsSlot } from "@/components/quick-tools/quick-tools-slot"
import { Sidebar } from "@/components/sidebar"
import { Toaster } from "@/components/ui/toaster"
import { useAuth } from "@/hooks/use-auth"
import { useSidebarNavigation } from "@/hooks/use-sidebar-navigation"

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { role, user } = useAuth()
  const { items } = useSidebarNavigation()

  return (
    <QuickToolsProvider userId={user?.id}>
      <div data-feedback-viewport className="flex h-screen flex-col overflow-hidden">
        <Header onMenuClick={() => setSidebarOpen((prev) => !prev)} />
        <div className="flex flex-1 overflow-hidden">
          <Sidebar
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            role={role}
            items={items}
          />
          <main className="flex-1 overflow-y-auto bg-background p-4 md:p-6">
            <PortalActivity>{children}</PortalActivity>
          </main>
        </div>
        <CommandPalette items={items} role={role} />
        <Toaster />
      </div>
      <QuickToolsSlot />
      {user && <FeedbackDialog />}
    </QuickToolsProvider>
  )
}
