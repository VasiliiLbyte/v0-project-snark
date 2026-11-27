/**
 * Утилиты E2E-авторизации (Playwright, Фаза 2).
 *
 * Учётки берутся из .env.local (как в scripts/seed-dev-users.ts):
 *   DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD        → role=admin       (default admin@snark.ru)
 *   DEV_HR_EMAIL / DEV_HR_PASSWORD              → role=department_head  (default hr@snark.ru)
 *   DEV_EMPLOYEE_EMAIL / DEV_EMPLOYEE_PASSWORD  → role=department_head    (default employee@snark.ru)
 *
 * Пароли НЕ хардкодим: если переменная не задана — падаем с понятной ошибкой.
 * Demo-сотрудники (scripts/seed-demo.ts, роль department_head) используют DEMO_PASSWORD.
 */
import path from "node:path"
import { request as playwrightRequest, type BrowserContext, type Page, type APIRequestContext } from "@playwright/test"

export const TEST_ACCOUNTS = ["admin", "second_department_head", "department_head"] as const
export type TestAccount = (typeof TEST_ACCOUNTS)[number]

export interface Credentials {
  email: string
  password: string
}

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..")
/** StorageState создаются global-setup.ts в рантайме; не коммитить. */
export const STORAGE_STATE_DIR = path.join(__dirname, "..", ".auth")

let envLoaded = false

export function loadEnv(): void {
  if (envLoaded) return
  try {
    process.loadEnvFile(path.join(REPO_ROOT, ".env.local"))
  } catch (error) {
    console.warn(
      `[e2e:auth] .env.local не найден (${(error as Error).message}) — используем process.env как есть.`
    )
  }
  envLoaded = true
}

/** Base URL для API/globalSetup — согласован с playwright.config (PORT / BASE_URL). */
export function e2eBaseURL(): string {
  loadEnv()
  const fromEnv = process.env.BASE_URL?.trim()
  if (fromEnv) return fromEnv.replace(/\/$/, "")
  const port = Number(process.env.PORT ?? 3000)
  return `http://localhost:${port}`
}

const CREDENTIAL_ENV: Record<
  TestAccount,
  { emailEnv: string; passwordEnv: string; defaultEmail: string }
> = {
  admin: {
    emailEnv: "DEV_ADMIN_EMAIL",
    passwordEnv: "DEV_ADMIN_PASSWORD",
    defaultEmail: "admin@snark.ru",
  },
  second_department_head: {
    emailEnv: "DEV_HR_EMAIL",
    passwordEnv: "DEV_HR_PASSWORD",
    defaultEmail: "hr@snark.ru",
  },
  department_head: {
    emailEnv: "DEV_EMPLOYEE_EMAIL",
    passwordEnv: "DEV_EMPLOYEE_PASSWORD",
    defaultEmail: "employee@snark.ru",
  },
}

export function credentialsFor(role: TestAccount): Credentials {
  loadEnv()
  const email = (process.env[CREDENTIAL_ENV[role].emailEnv] ?? CREDENTIAL_ENV[role].defaultEmail)
    .trim()
    .toLowerCase()
  const password = process.env[CREDENTIAL_ENV[role].passwordEnv]?.trim() ?? ""
  if (!password) {
    throw new Error(
      `[e2e] Пароль роли ${role} не задан: укажите ${CREDENTIAL_ENV[role].passwordEnv} в .env.local ` +
        "(см. .env.example) и выполните pnpm seed:dev-users."
    )
  }
  return { email, password }
}

/** Учётные записи demo-сотрудников (scripts/seed-demo.ts), все role=department_head, пароль — DEMO_PASSWORD. */
export const DEMO_ACCOUNT_EMAILS: string[] = [
  "i.ivanov@snark.ru",
  "a.petrova@snark.ru",
  "m.sidorov@snark.ru",
  "e.kozlova@snark.ru",
  "a.novikov@snark.ru",
  "y.morozova@snark.ru",
  "d.volkov@snark.ru",
  "t.lebedeva@snark.ru",
  "a.sokolov@snark.ru",
  "o.nikitina@snark.ru",
]

export function storageStateFor(role: TestAccount): string {
  return path.join(STORAGE_STATE_DIR, `${role}.json`)
}

/**
 * Вход через API POST /api/auth/login: httpOnly-cookie access_token/refresh_token
 * попадают в общий cookie-jar браузерного контекста (context.request).
 */
export async function loginViaApi(
  context: BrowserContext,
  credentials: Credentials
): Promise<void> {
  const response = await context.request.post("/api/auth/login", {
    data: { email: credentials.email, password: credentials.password },
  })
  if (!response.ok()) {
    throw new Error(
      `[e2e] login ${credentials.email} failed: ${response.status()} ${await response.text()}`
    )
  }
}

/** Вход через UI: /login → #email / #password → кнопка «Войти» → /dashboard. */
export async function loginViaUi(page: Page, credentials: Credentials): Promise<void> {
  await page.goto("/login")
  await page.getByRole("heading", { name: "Вход в корпоративный портал" }).waitFor()
  const email = page.locator("#email")
  const password = page.locator("#password")
  await email.fill(credentials.email)
  await password.fill(credentials.password)
  await page.getByRole("button", { name: "Войти" }).click()
  await page.waitForURL("**/dashboard")
}

/** API-контекст с куками конкретной роли (storageState из global-setup). */
export async function apiAs(
  _request: APIRequestContext,
  role: TestAccount
): Promise<APIRequestContext> {
  loadEnv()
  // Фикстура request — APIRequestContext без newContext; создаём через playwrightRequest.
  return playwrightRequest.newContext({
    baseURL: e2eBaseURL(),
    storageState: storageStateFor(role),
  })
}

/**
 * Свежий API-контекст: POST /api/auth/login (не storageState).
 * Обход D-2 — устаревший access JWT после длинного Playwright-прогона.
 */
export async function apiLoggedInAs(role: TestAccount): Promise<APIRequestContext> {
  loadEnv()
  const ctx = await playwrightRequest.newContext({ baseURL: e2eBaseURL() })
  const creds = credentialsFor(role)
  const res = await ctx.post("/api/auth/login", {
    data: { email: creds.email, password: creds.password },
  })
  if (!res.ok()) {
    const body = await res.text()
    await ctx.dispose()
    throw new Error(`[e2e] apiLoggedInAs(${role}) login failed: ${res.status()} ${body}`)
  }
  return ctx
}

/** API-контекст без куки — для негативных 401-проверок. */
export async function apiWithoutAuth(_request: APIRequestContext): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: e2eBaseURL(),
    storageState: { cookies: [], origins: [] },
  })
}
