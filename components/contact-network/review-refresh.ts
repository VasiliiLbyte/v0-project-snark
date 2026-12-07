const intervalMs = 30_000

export function reviewRefresh(load: () => void) {
  let last = -Infinity
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    clearTimeout(timer)
    timer = undefined
  }
  function now() {
    cancel()
    last = Date.now()
    load()
  }
  function resume() {
    const delay = last + intervalMs - Date.now()
    if (delay <= 0) now()
    else timer ??= setTimeout(now, delay)
  }
  return { now, resume, cancel }
}
