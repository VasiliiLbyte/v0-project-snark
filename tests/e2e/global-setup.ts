import fs from "node:fs"
import { request } from "@playwright/test"
import {
  TEST_ACCOUNTS,
  credentialsFor,
  e2eBaseURL,
  loadEnv,
  STORAGE_STATE_DIR,
  storageStateFor,
} from "./helpers/auth"

/**
 * Глобальный setup: вход через API для всех ролей и сохранение storageState.
 * Playwright запускает webServer до globalSetup, поэтому dev-сервер уже доступен.
 * Учётки должны быть посеяны: pnpm seed:dev-users (+ pnpm db:seed для demo).
 */
export default async function globalSetup(): Promise<void> {
  loadEnv()
  fs.mkdirSync(STORAGE_STATE_DIR, { recursive: true })

  for (const role of TEST_ACCOUNTS) {
    const { email, password } = credentialsFor(role)
    const context = await request.newContext({ baseURL: e2eBaseURL() })
    try {
      const response = await context.post("/api/auth/login", {
        data: { email, password },
      })
      if (!response.ok()) {
        const body = await response.text()
        throw new Error(
          `[globalSetup] вход [${role}] ${email} не удался (${response.status()}): ${body}.\n` +
            "Проверьте: 1) dev-сервер поднят (webServer ответил); 2) учётки посеяны " +
            "(pnpm seed:dev-users); 3) пароль роли задан в .env.local (см. README-e2e.md)."
        )
      }
      await context.storageState({ path: storageStateFor(role) })
    } finally {
      await context.dispose()
    }
  }
}
