import type { DocType } from './types'

const KEY = 'plainly.history.v2'
const MAX_ENTRIES = 8

export interface HistoryEntry {
  id: string
  createdAt: number
  title: string
  docType: DocType
  deadlineIso?: string
  deadlineTime?: string
  source: string
  checked: string[]
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((e) => e && typeof e.id === 'string' && typeof e.source === 'string')
      .slice(0, MAX_ENTRIES) as HistoryEntry[]
  } catch {
    return []
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
  } catch {
    // Storage can be unavailable (private mode, quota). The app still works without history.
  }
}

export function upsertHistory(entries: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...entries.filter((e) => e.id !== entry.id)].slice(0, MAX_ENTRIES)
  saveHistory(next)
  return next
}

export function removeHistory(entries: HistoryEntry[], id: string): HistoryEntry[] {
  const next = entries.filter((e) => e.id !== id)
  saveHistory(next)
  return next
}

export function clearHistory(): HistoryEntry[] {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  return []
}
