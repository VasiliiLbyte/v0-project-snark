import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { indexSheet, searchSheets } from "@/lib/contact-network/search"
import { ReaderSearch } from "@/components/contact-network/reader-search"

const index = [
  { number: 2, title: "Содержание", preview: "Содержание ИК-55", text: "содержание ик-55" },
  {
    number: 12,
    title: "10103 Изоляционная консоль ИК-55",
    preview: "Нагрузка не менее 2,5",
    text: "10103 изоляционная консоль ик-55 нагрузка не менее 2,5",
  },
]
afterEach(cleanup)
it("предлагает карточку изделия раньше ссылки из содержания и открывает её по Enter", () => {
  const choose = vi.fn()
  render(<ReaderSearch index={index} choose={choose} />)
  const input = screen.getByLabelText("Поиск по альбому")
  fireEvent.change(input, { target: { value: " ИК-55 " } })
  expect(screen.getByRole("status")).toHaveTextContent("Найдено страниц · 2")
  fireEvent.keyDown(input, { key: "Enter" })
  expect(choose).toHaveBeenCalledWith(12, "ик-55")
  expect(screen.queryByRole("status")).toBeNull()
})
it("ищет значение из таблицы, выделяет фрагмент и закрывает выдачу по Escape", () => {
  render(<ReaderSearch index={index} choose={vi.fn()} />)
  const input = screen.getByLabelText("Поиск по альбому")
  fireEvent.change(input, { target: { value: "не менее 2,5" } })
  const hit = screen.getByRole("button", { name: /10103/ })
  expect(within(hit).getByText("не менее 2,5").tagName).toBe("MARK")
  fireEvent.keyDown(input, { key: "Escape" })
  expect(screen.queryByRole("status")).toBeNull()
})
it("отмечает текущий лист в оглавлении и показывает пустую выдачу", () => {
  render(<ReaderSearch index={index} current={12} choose={vi.fn()} />)
  expect(screen.getByRole("button", { name: /10103/ })).toHaveAttribute("aria-current", "page")
  fireEvent.change(screen.getByLabelText("Поиск в альбоме"), { target: { value: "неизвестное" } })
  expect(screen.getByRole("status")).toHaveTextContent("Ничего не найдено")
})

it("находит фразу через границу соседних ячеек и сохраняет регистр в подсказке", () => {
  const sheet = indexSheet({
    number: 10,
    title: "Лист",
    color: "",
    group: "",
    figures: [],
    body: { tag: "tr", kind: "", children: ["Нагрузка", "Не менее 2,5"] },
  })
  expect(sheet.preview).toBe("Нагрузка Не менее 2,5")
  expect(searchSheets([sheet], "нагрузка не менее")).toEqual([sheet])
})
