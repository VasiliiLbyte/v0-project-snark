import path from "node:path"
import { defineConfig, devices } from "@playwright/test"
import { e2eBaseURL } from "./helpers/auth"

const BASE_URL = e2eBaseURL()
const E2E_DIR = __dirname
const REPO_ROOT = path.resolve(__dirname, "..", "..")

/**
 * E2E-сетка Фазы 2 (SNARK-портал).
 *
 * - webServer сам поднимает `npx pnpm@9.15.4 dev` (next dev --webpack) из корня.
 * - globalSetup логинит администратора и две учётки руководителей отделов через /api/auth/login
 *   и сохраняет storageState в tests/e2e/.auth/*.json (см. helpers/auth.ts).
 * - Учётки берутся из .env.local: DEV_ADMIN_PASSWORD / DEV_HR_PASSWORD /
 *   DEV_EMPLOYEE_PASSWORD (создаются скриптами seed:dev-users + db:seed).
 * - baseURL: PORT / BASE_URL (см. e2eBaseURL).
 * - testDir/globalSetup — абсолютные пути (__dirname), чтобы корневой
 *   re-export `playwright.config.ts` не ломал resolve относительно корня.
 */
export default defineConfig({
  testDir: E2E_DIR,
  globalSetup: path.join(E2E_DIR, "global-setup.ts"),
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
    command: "npx pnpm@9.15.4 dev",
    cwd: REPO_ROOT,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
