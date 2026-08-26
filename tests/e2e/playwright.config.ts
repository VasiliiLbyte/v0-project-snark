import path from "node:path"
import { defineConfig, devices } from "@playwright/test"

const PORT = Number(process.env.PORT ?? 3000)
const BASE_URL = `http://localhost:${PORT}`
const REPO_ROOT = path.resolve(__dirname, "..", "..")

/**
 * E2E-сетка Фазы 2 (SNARK-портал).
 *
 * - webServer сам поднимает `pnpm dev` (next dev --webpack) из корня репозитория.
 * - globalSetup логинит роли admin / hr_manager / employee через /api/auth/login
 *   и сохраняет storageState в tests/e2e/.auth/*.json (см. helpers/auth.ts).
 * - Учётки берутся из .env.local: DEV_ADMIN_PASSWORD / DEV_HR_PASSWORD /
 *   DEV_EMPLOYEE_PASSWORD (создаются скриптами pnpm seed:dev-users + pnpm db:seed).
 */
export default defineConfig({
  testDir: ".",
  globalSetup: "./global-setup.ts",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "pnpm dev",
    cwd: REPO_ROOT,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
