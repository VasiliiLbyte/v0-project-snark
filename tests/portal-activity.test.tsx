import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { LastSeen, PortalActivity } from "@/components/employees/portal-activity"
import { activityLabel } from "@/lib/portal-data/activity"

const refresh = vi.fn()
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "viewer" }, refresh }) }))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("Активность на портале", () => {
  it("отделяет две минуты присутствия от последнего посещения", () => {
    const now = Date.parse("2026-12-04T21:30:00Z")
    expect(activityLabel(now - 119999, now).text).toBe("В сети")
    expect(activityLabel(now - 120000, now).text).toBe("На портале 2 мин назад")
    expect(activityLabel(now - 59 * 60000, now).text).toBe("На портале 59 мин назад")
    expect(activityLabel(now - 3600000, now).text).toBe("На портале вчера в 23:30 МСК")
    expect(activityLabel(now - 172800000, now).text).toBe("На портале 03.12.2026 в 00:30 МСК")
    expect(activityLabel(now, now + 3600000).text).toBe("На портале сегодня в 00:30 МСК")
  })

  it("обновляет список одним запросом, не продлевает активность при простое и пропускает скрытую вкладку", async () => {
    vi.useFakeTimers()
    const start = Date.now()
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false)
    const fetcher = vi.fn(async () => Response.json({ now: Date.now(), seen: { a: start } }))
    vi.stubGlobal("fetch", fetcher)
    const view = render(<PortalActivity><LastSeen userId="a" /><LastSeen userId="b" /></PortalActivity>)
    try {
      await act(async () => { await vi.advanceTimersByTimeAsync(1) })
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(screen.getByText("В сети")).toBeInTheDocument()
      expect(document.querySelectorAll("time")).toHaveLength(1)
      await act(async () => { await vi.advanceTimersByTimeAsync(120000) })
      expect(screen.getByText("На портале 2 мин назад")).toBeInTheDocument()
      const payloads = vi.mocked(fetch).mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
      expect(payloads[0]).toEqual({ active: true, ids: ["a", "b"] })
      expect(payloads.slice(1).every(item => !item.active)).toBe(true)
      hidden.mockReturnValue(true)
      await act(async () => { await vi.advanceTimersByTimeAsync(60000) })
      expect(fetcher).toHaveBeenCalledTimes(payloads.length)
      hidden.mockReturnValue(false)
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")) })
      expect(JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.body)).active).toBe(true)
    } finally {
      view.unmount()
      hidden.mockRestore()
    }
  })
})
