interface WatchOptions {
  revision(): Promise<ReadonlyMap<string, string>>
  ready(): boolean
  reload(): Promise<unknown>
  intervalMs?: number
  quietMs?: number
}

/** Poll exact authorized paths, not the parent directory or the old file inode. */
export function watchModel({
  revision,
  ready,
  reload,
  intervalMs = 300,
  quietMs = 550,
}: WatchOptions): () => void {
  let stopped = false
  let previous: ReadonlyMap<string, string> | undefined
  let pendingAt: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const poll = async () => {
    try {
      const snapshot = await revision()
      if (stopped) return
      const now = Date.now()
      // A new dependency has no baseline yet. A missing or atomically replaced
      // file keeps its key but changes its fingerprint.
      if (
        previous &&
        [...snapshot].some(([key, mark]) => previous!.has(key) && previous!.get(key) !== mark)
      ) {
        pendingAt = now
      }
      previous = snapshot
      if (pendingAt !== undefined && now - pendingAt >= quietMs && ready()) {
        pendingAt = undefined
        await reload()
      }
    } catch {
      // A failed stat is transient. Keep the last complete baseline and retry.
    } finally {
      if (!stopped) timer = setTimeout(() => void poll(), intervalMs)
    }
  }

  void poll()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
