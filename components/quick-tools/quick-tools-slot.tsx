"use client"

import { useId, useLayoutEffect } from "react"
import { QuickToolsLauncher } from "@/components/quick-tools/quick-tools-launcher"
import { useQuickTools } from "@/components/quick-tools/quick-tools-provider"

export function QuickToolsSlot({ dialog = false, mobileInHeader = false }: { dialog?: boolean; mobileInHeader?: boolean }) {
  const tools = useQuickTools()
  const id = useId()
  const registerDialog = tools?.registerDialog

  useLayoutEffect(() => {
    if (dialog) return registerDialog?.(id)
  }, [dialog, id, registerDialog])

  if (!tools?.preferences?.enabled || tools.activeDialog !== (dialog ? id : undefined)) return null

  return (
    <QuickToolsLauncher
      inDialog={dialog}
      mobileInHeader={mobileInHeader}
      position={tools.preferences.position}
      onMove={(position) => tools.updatePreferences({ position })}
      feedbackOpen={tools.feedbackTrigger !== null}
      onFeedback={tools.setFeedbackTrigger}
    />
  )
}
