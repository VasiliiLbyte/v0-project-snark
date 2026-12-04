export const onlineWindowMs = 2 * 60_000
export type ActivitySnapshot = { now: number; seen: Record<string, number> }

const zone = "Europe/Moscow"
const date = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, day: "2-digit", month: "2-digit", year: "numeric" })
const time = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, hour: "2-digit", minute: "2-digit" })

export function activityLabel(seen: number, now: number) {
  const age = Math.max(0, now - seen)
  const online = age < onlineWindowMs
  const day = date.format(seen)
  const clock = time.format(seen)
  const title = `Последняя активность на портале — ${day}, ${clock} МСК`
  if (online) return { online, title, text: "В сети" }
  if (age < 3_600_000) return { online, title, text: `На портале ${Math.floor(age / 60_000)} мин назад` }
  const when = day === date.format(now) ? "сегодня" : day === date.format(now - 86_400_000) ? "вчера" : day
  return { online, title, text: `На портале ${when} в ${clock} МСК` }
}
