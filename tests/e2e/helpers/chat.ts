import type { BrowserContext, Page } from "@playwright/test"
import {
  DEMO_ACCOUNT_EMAILS,
  type Credentials,
  e2eBaseURL,
  loadEnv,
  loginViaApi,
} from "./auth"

/** Demo peer для DM (scripts/seed-demo.ts): Иванов Иван Иванович. */
export const DEMO_PEER_EMAIL = DEMO_ACCOUNT_EMAILS[0]

export function credentialsForDemo(email = DEMO_PEER_EMAIL): Credentials {
  loadEnv()
  const password = process.env.DEMO_PASSWORD?.trim() ?? ""
  if (!password) {
    throw new Error(
      "[e2e] DEMO_PASSWORD не задан: добавьте в .env.local и выполните pnpm db:seed " +
        "(demo-сотрудники для чат-journey)."
    )
  }
  return { email: email.trim().toLowerCase(), password }
}

export async function loginDemoContext(context: BrowserContext, email?: string): Promise<void> {
  await loginViaApi(context, credentialsForDemo(email))
}

/** userId текущей сессии через GET /api/users/me. */
export async function resolvePeerUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get("/api/users/me")
  if (!response.ok()) {
    throw new Error(`[e2e] GET /api/users/me failed: ${response.status()} ${await response.text()}`)
  }
  const body = (await response.json()) as { profile?: { userId?: string }; userId?: string }
  const userId = body.profile?.userId ?? body.userId
  if (!userId) {
    throw new Error("[e2e] GET /api/users/me: userId отсутствует в ответе")
  }
  return userId
}

/** Ждёт установки SSE-соединения /api/chat/events. */
export async function waitForChatSse(page: Page): Promise<void> {
  const sseReady = page.waitForResponse(
    (response) => response.url().includes("/api/chat/events") && response.ok(),
    { timeout: 15_000 }
  )
  await page.goto("/chat")
  await sseReady
}

/** POST /api/chat/direct — создать/найти DM (fallback setup). */
export async function createDirectChannel(
  context: BrowserContext,
  peerId: string
): Promise<string> {
  const response = await context.request.post("/api/chat/direct", {
    data: { peerId },
  })
  if (!response.ok()) {
    throw new Error(
      `[e2e] POST /api/chat/direct failed: ${response.status()} ${await response.text()}`
    )
  }
  const body = (await response.json()) as { item?: { id?: string } }
  const channelId = body.item?.id
  if (!channelId) {
    throw new Error("[e2e] POST /api/chat/direct: channel id отсутствует")
  }
  return channelId
}

export { e2eBaseURL }
