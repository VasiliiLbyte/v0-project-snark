import { act, render, screen } from "@testing-library/react"
import { vi } from "vitest"
import { DashboardClock } from "@/components/dashboard-clock"

it("обновляет дату и время на границе московской полуночи", () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date("2026-12-03T20:59:59.750Z"))
    const view = render(<DashboardClock />)
    expect(screen.getByText("03.12.2026, 23:59 МСК")).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(250) })
    expect(screen.getByText("04.12.2026, 00:00 МСК")).toBeInTheDocument()
    view.unmount()
  } finally {
    vi.useRealTimers()
  }
})
