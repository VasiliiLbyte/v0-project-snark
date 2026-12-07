// Keep the window local to this process, as for employee activity.
// Serialize only the same key. Publish the new window after the caller's transaction commits.
const maxKeys = 5000
type Entry = { mode: string; until: number }

export function createReadWindow(durationMs: number) {
  const recent = new Map<string, Entry>()
  const pending = new Map<string, Promise<void>>()

  return async function read<T>(key: string, run: (shouldLog: (mode: string) => boolean) => Promise<T>): Promise<T> {
    const previous = pending.get(key) ?? Promise.resolve()
    const operation = previous.then(async () => {
      let next: Entry | undefined
      const result = await run((mode) => {
        const last = recent.get(key)
        const now = Date.now()
        if (last?.mode === mode && now < last.until) return false
        next = { mode, until: now + durationMs }
        return true
      })
      if (next) {
        if (recent.size >= maxKeys && !recent.has(key)) recent.clear()
        recent.set(key, next)
      }
      return result
    })
    // A failed read is returned to its caller, but must not block the next one.
    const done = operation.then(
      () => undefined,
      () => undefined,
    )
    pending.set(key, done)
    try {
      return await operation
    } finally {
      if (pending.get(key) === done) pending.delete(key)
    }
  }
}
