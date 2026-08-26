/* eslint-disable no-console */
/**
 * perf:bench — бенчмарк API/страниц портала (Фаза 3, baseline «до»).
 * Запуск: pnpm perf:bench (или tsx scripts/perf-bench.ts)
 * Требует: .env.local (DEV_EMPLOYEE_*), портал на PORT (по умолчанию 3001).
 * Секреты не выводятся.
 */
import { config } from "dotenv"
config({ path: ".env.local" })
import { writeFileSync } from "node:fs"

const PORT = process.env.PORT ?? "3001"
const BASE = `http://localhost:${PORT}`
const N = 7 // прогрев 1 + 7 замеров
const OUT = "/Users/vasilii/.openclaw-autoclaw/workspace/.cluster/snark-phase3-perf-20260826/perf-results.md"

const email = process.env.DEV_EMPLOYEE_EMAIL ?? "employee@snark.ru"
const password = process.env.DEV_EMPLOYEE_PASSWORD ?? ""

async function timed(fn: () => Promise<Response>) {
  const t0 = performance.now()
  const res = await fn()
  const total = performance.now() - t0
  const ttfb = res.headers.get("x-ttfb") ? Number(res.headers.get("x-ttfb")) : total
  return { status: res.status, total, ttfb, res }
}

function stats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b)
  const med = sorted[Math.floor(sorted.length / 2)]
  const p95 = sorted[Math.floor(sorted.length * 0.95)]
  const p99 = sorted[Math.floor(sorted.length * 0.99)]
  return { med, p95, p99 }
}

async function main() {
  if (!password) throw new Error("DEV_EMPLOYEE_PASSWORD не задан в .env.local")

  // 1) логин и cookie jar
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    redirect: "manual",
  })
  if (loginRes.status !== 200) throw new Error(`login failed: ${loginRes.status}`)
  const setCookies = loginRes.headers.getSetCookie?.() ?? []
  const cookie = setCookies.map((c) => c.split(";")[0]).join("; ")
  console.log(`login OK (${email}), cookies: ${setCookies.length}`)

  const authHeaders = { Cookie: cookie }
  const routes: Array<{ name: string; url: string; headers?: Record<string, string> }> = [
    { name: "GET /api/users/me", url: "/api/users/me", headers: authHeaders },
    { name: "GET /api/tasks", url: "/api/tasks", headers: authHeaders },
    { name: "GET /api/chat/channels", url: "/api/chat/channels", headers: authHeaders },
    { name: "GET /api/vacations", url: "/api/vacations", headers: authHeaders },
    { name: "GET /api/tickets", url: "/api/tickets", headers: authHeaders },
    { name: "GET /api/news", url: "/api/news", headers: authHeaders },
    { name: "GET /api/knowledge", url: "/api/knowledge", headers: authHeaders },
    { name: "GET /api/documents", url: "/api/documents", headers: authHeaders },
    { name: "GET /api/birthdays", url: "/api/birthdays", headers: authHeaders },
    { name: "GET /api/events", url: "/api/events", headers: authHeaders },
    { name: "GET /api/notifications", url: "/api/notifications", headers: authHeaders },
    { name: "GET /api/tasks/stats", url: "/api/tasks/stats", headers: authHeaders },
    { name: "GET /login (HTML, anon)", url: "/login" },
    { name: "GET /dashboard (HTML, auth)", url: "/dashboard", headers: authHeaders },
    { name: "GET /tasks (HTML, auth)", url: "/tasks", headers: authHeaders },
  ]

  const rows: Array<{ name: string; status: number; med: number; p95: number; p99: number; cold: number }> = []
  for (const r of routes) {
    const totals: number[] = []
    let status = 0
    let cold = 0
    for (let i = 0; i <= N; i++) {
      const { status: st, total } = await timed(() => fetch(BASE + r.url, { headers: r.headers, redirect: "manual" }))
      if (i === 0) { cold = total; status = st; continue }
      totals.push(total)
    }
    const { med, p95, p99 } = stats(totals)
    rows.push({ name: r.name, status, med: Math.round(med), p95: Math.round(p95), p99: Math.round(p99), cold: Math.round(cold) })
    console.log(`${r.name.padEnd(34)} ${status}  med=${Math.round(med)}ms p95=${Math.round(p95)}ms p99=${Math.round(p99)}ms cold=${Math.round(cold)}ms`)
  }

  const lines = [
    "# PERF — результаты замера (Фаза 3, baseline «до»)",
    "",
    `Дата: ${new Date().toISOString()} · порт ${PORT} · prod-сборка (next start) · N=7 после прогрева · employee: ${email}`,
    "",
    "| Эндпоинт | Статус | Медиана, мс | p95, мс | p99, мс | Холодный, мс |",
    "|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.name} | ${r.status} | ${r.med} | ${r.p95} | ${r.p99} | ${r.cold} |`),
    "",
    "Целевые ориентиры (ТЗ): API-списки p95 < 500 мс; страницы TTFB < 300 мс; SSE < 2 c (не замерялось в этом прогоне).",
  ]
  writeFileSync(OUT, lines.join("\n"))
  console.log(`\nрезультаты → ${OUT}`)
}

main().catch((e) => { console.error("perf-bench failed:", e.message); process.exit(1) })
