import type { RecentModel } from './files'

const KEY = 'glbview.recent-models.v1'
const LIMIT = 8

export function readRecentModels(storage: Storage): RecentModel[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(KEY) ?? '[]')
    if (!Array.isArray(value)) return []
    return value
      .filter((item): item is RecentModel =>
        Boolean(
          item &&
          typeof item.path === 'string' &&
          item.path.length > 0 &&
          item.path.length < 4096 &&
          !item.path.includes('\0') &&
          typeof item.name === 'string' &&
          item.name.length > 0 &&
          item.name.length < 512,
        ),
      )
      .slice(0, LIMIT)
      .map(({ path, name }) => ({ path, name }))
  } catch {
    return []
  }
}

export function addRecentModel(
  existing: readonly RecentModel[],
  model: RecentModel,
): RecentModel[] {
  return [model, ...existing.filter(({ path }) => path !== model.path)].slice(0, LIMIT)
}

export function writeRecentModels(storage: Storage, recent: readonly RecentModel[]): void {
  try {
    if (recent.length) storage.setItem(KEY, JSON.stringify(recent))
    else storage.removeItem(KEY)
  } catch {
    // The in-memory list still works when the browser or webview disallows storage.
  }
}
