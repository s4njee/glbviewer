import { decodeLookSettings } from './lookFile'
import type { SavedLook } from './types'

export const LEGACY_LOOKS = 'glbview.looks'
export const SAVED_LOOKS = 'glbview.looks.v1'

function records(value: unknown): { looks: SavedLook[]; skipped: number } {
  if (!Array.isArray(value)) throw new Error('invalid saved-look list')
  const looks: SavedLook[] = []
  for (const item of value) {
    if (!item || typeof item.name !== 'string') continue
    try {
      looks.push({ name: item.name, data: decodeLookSettings(item.data) })
    } catch {
      // One invalid entry must not hide the other saved looks.
    }
  }
  return { looks, skipped: value.length - looks.length }
}

function decode(raw: string): ReturnType<typeof records> {
  const document = JSON.parse(raw)
  if (document?.version !== 1) throw new Error('unknown saved-look version')
  return records(document.looks)
}

export function writeSavedLooks(storage: Storage, looks: SavedLook[]): void {
  const existing = storage.getItem(SAVED_LOOKS)
  if (existing !== null) decode(existing) // Never replace an unrecognized or unreadable document.
  storage.setItem(SAVED_LOOKS, JSON.stringify({ version: 1, looks }))
}

export function readSavedLooks(
  storage: Storage,
): ReturnType<typeof records> & { migrationPending: boolean } {
  const raw = storage.getItem(SAVED_LOOKS)
  if (raw !== null) return { ...decode(raw), migrationPending: false }
  const legacy = storage.getItem(LEGACY_LOOKS)
  if (legacy === null) return { looks: [], skipped: 0, migrationPending: false }
  const result = records(JSON.parse(legacy))
  // Leave the original intact for a rollback or manual recovery. Run once
  // across restarts, and do not let a quota error discard the in-memory looks.
  try {
    writeSavedLooks(storage, result.looks)
    return { ...result, migrationPending: false }
  } catch {
    return { ...result, migrationPending: true }
  }
}
