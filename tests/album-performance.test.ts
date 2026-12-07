import { afterEach, describe, expect, it, vi } from "vitest"
import { createReadWindow } from "@/lib/audit/read-window"
import { reviewRefresh } from "@/components/contact-network/review-refresh"
import { normalize, type Sheet } from "@/lib/contact-network/model"
import { compactSheet, indexSheet, searchSheets } from "@/lib/contact-network/search"
import data from "@/lib/contact-network/pages.json"

afterEach(() => {
  vi.useRealTimers()
})

it("все 162 листа сохраняют поисковый текст и порядок выдачи без передачи search", () => {
  const original = data.pages as (Sheet & { search: string })[]
  const pages = original.map(compactSheet)
  expect(pages.every((p) => !("search" in p))).toBe(true)
  const index = pages.map(indexSheet)
  expect(index.map((p) => p.text)).toEqual(original.map((p) => normalize([p.title, p.group, p.search].join(" "))))
  for (const query of [
    "",
    "10",
    "10101",
    "ИК-55",
    "Болт изолирующий",
    "  НЕ   МЕНЕЕ ",
    "трОС",
    "разрушающая",
    "продолжение",
    "нет такого изделия",
  ]) {
    const q = normalize(query)
    const expected = original
      .filter((p) => String(p.number) === q || normalize([p.title, p.group, p.search].join(" ")).includes(q))
      .sort((a, b) => Number(String(b.number) === q) - Number(String(a.number) === q))
    expect(searchSheets(index, query).map((p) => p.number)).toEqual(expected.map((p) => p.number))
  }
})

describe("Окно аудита", () => {
  it("повторы не продлевают окно, граница и смена режима в обе стороны записываются", async () => {
    vi.useFakeTimers()
    const window = createReadWindow(600_000)
    const log: string[] = []
    const read = (mode: string, user = "a") =>
      window(user, async (shouldLog) => {
        if (shouldLog(mode)) log.push(user + mode)
      })
    await read("own")
    vi.advanceTimersByTime(599_999)
    await read("own")
    await read("own", "b")
    expect(log).toEqual(["aown", "bown"])
    vi.advanceTimersByTime(1)
    await read("own")
    await read("all")
    await read("all")
    await read("own")
    expect(log).toEqual(["aown", "bown", "aown", "aall", "aown"])
  })
  it("параллельные запросы читают данные каждый раз, но пишут один раз после успешной транзакции", async () => {
    const window = createReadWindow(600_000)
    const failed = window("u", async (shouldLog) => {
      expect(shouldLog("own")).toBe(true)
      throw Error("rollback")
    })
    const reads = [1, 2, 3].map((n) => window("u", async (shouldLog) => [n, shouldLog("own")]))
    await expect(failed).rejects.toThrow("rollback")
    expect(await Promise.all(reads)).toEqual([
      [1, true],
      [2, false],
      [3, false],
    ])
  })
  it("разные списки активности сохраняют независимые окна по 15 минут", async () => {
    vi.useFakeTimers()
    const window = createReadWindow(900_000)
    const read = (key: string) => window(key, async (shouldLog) => shouldLog("employees:activity:read"))
    expect(await read("u:a,b")).toBe(true)
    expect(await read("u:a")).toBe(true)
    vi.advanceTimersByTime(899_999)
    expect(await read("u:a,b")).toBe(false)
    vi.advanceTimersByTime(1)
    expect(await read("u:a,b")).toBe(true)
  })
})

it("focus и pageshow делят один таймер, ручное чтение немедленно отменяет отложенное", () => {
  vi.useFakeTimers()
  const load = vi.fn()
  const refresh = reviewRefresh(load)
  refresh.now()
  refresh.resume()
  refresh.resume()
  vi.advanceTimersByTime(29_999)
  expect(load).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1)
  expect(load).toHaveBeenCalledTimes(2)
  refresh.resume()
  refresh.now()
  vi.advanceTimersByTime(30_000)
  expect(load).toHaveBeenCalledTimes(3)
  refresh.resume()
  expect(load).toHaveBeenCalledTimes(4)
  refresh.resume()
  refresh.cancel()
  vi.runAllTimers()
  expect(load).toHaveBeenCalledTimes(4)
})
