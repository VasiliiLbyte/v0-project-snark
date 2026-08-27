/** ISO date YYYY-MM-DD (UTC). */
function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Диапазон отпуска для E2E: Mon–Wed, >0 рабочих дней, старт не раньше now+offsetDays.
 * Логика UTC согласована с lib/utils/working-days.ts.
 */
export function workingVacationRange(
  baseDate = new Date(),
  offsetDays = 21
): { start: string; end: string } {
  const start = new Date(baseDate)
  start.setUTCDate(start.getUTCDate() + offsetDays)
  // Сдвигаем к ближайшему понедельнику (1 = Mon)
  while (start.getUTCDay() !== 1) {
    start.setUTCDate(start.getUTCDate() + 1)
  }
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 2) // Mon–Wed = 3 рабочих дня
  return { start: toIsoDate(start), end: toIsoDate(end) }
}
