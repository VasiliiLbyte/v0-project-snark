import { expect, type Page } from "@playwright/test"

/** Radix toast title (см. components/ui/toaster.tsx → ToastTitle). */
export async function expectToast(page: Page, title: string): Promise<void> {
  await expect(page.getByText(title, { exact: true })).toBeVisible()
}
