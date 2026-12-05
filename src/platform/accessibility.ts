import { invoke, isTauri } from '@tauri-apps/api/core'

/** The browser uses its ARIA live region if no platform bridge is available. */
export async function announceDesktopStatus(message: string, important: boolean): Promise<boolean> {
  if (!isTauri()) return false
  return invoke<boolean>('announce_status', { message, important }).catch(() => false)
}
