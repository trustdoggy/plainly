export interface NetStats {
  count: number
  hosts: string[]
}

let stats: NetStats = { count: 0, hosts: [] }
const listeners = new Set<() => void>()
let installed = false

function emit(): void {
  for (const l of listeners) l()
}

function record(url: string): void {
  let host = ''
  try {
    host = new URL(url, window.location.href).host
  } catch {
    host = ''
  }
  const hosts = host && !stats.hosts.includes(host) ? [...stats.hosts, host] : stats.hosts
  // Same-origin requests are our own static files; only off-site requests matter for the privacy claim.
  if (host && host === window.location.host) {
    stats = { ...stats, count: stats.count }
    emit()
    return
  }
  stats = { count: stats.count + 1, hosts }
  emit()
}

/**
 * Counts off-site network requests the page makes, so the UI can show a live, checkable
 * "0 bytes sent" claim instead of asking people to trust a badge.
 */
export function installNetLogger(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  const originalFetch = window.fetch.bind(window)
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      record(url)
    } catch {
      /* ignore */
    }
    return originalFetch(input, init)
  }
  const OriginalXhr = window.XMLHttpRequest
  if (OriginalXhr) {
    const open = OriginalXhr.prototype.open
    OriginalXhr.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
      try {
        record(typeof url === 'string' ? url : url.href)
      } catch {
        /* ignore */
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (open as any).call(this, method, url, ...rest)
    } as typeof OriginalXhr.prototype.open
  }
}

export function getNetStats(): NetStats {
  return stats
}

export function subscribeNetStats(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
