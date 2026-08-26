import "@testing-library/jest-dom/vitest"

// jsdom не реализует эти Observer'ы, а motion (useInView) и recharts (ResponsiveContainer)
// их используют. Лёгкие no-op стабы, чтобы компоненты монтировались в тестовой среде.
class MockObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

if (!("IntersectionObserver" in globalThis)) {
  globalThis.IntersectionObserver = MockObserver as unknown as typeof IntersectionObserver
}
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = MockObserver as unknown as typeof ResizeObserver
}
