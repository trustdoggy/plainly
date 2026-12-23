function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function pipeThrough(bytes: Uint8Array, stream: TransformStream<Uint8Array, Uint8Array>): Promise<Uint8Array> {
  const src = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
  const out = src.pipeThrough(stream)
  const reader = out.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      chunks.push(value)
      total += value.length
    }
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    merged.set(c, offset)
    offset += c.length
  }
  return merged
}

/**
 * The document is encoded INTO the URL fragment (#doc=...), which browsers never send to a server.
 * Nothing is stored anywhere: whoever has the link can open the same document.
 */
export async function encodeDocForUrl(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  if (typeof CompressionStream !== 'undefined') {
    try {
      const deflated = await pipeThrough(bytes, new CompressionStream('deflate-raw') as TransformStream<Uint8Array, Uint8Array>)
      return `z.${bytesToBase64Url(deflated)}`
    } catch {
      // fall through to the uncompressed form
    }
  }
  return `b.${bytesToBase64Url(bytes)}`
}

export async function decodeDocFromUrl(value: string): Promise<string | null> {
  try {
    const dot = value.indexOf('.')
    if (dot < 0) return null
    const kind = value.slice(0, dot)
    const payload = value.slice(dot + 1)
    let bytes = base64UrlToBytes(payload)
    if (kind === 'z') {
      if (typeof DecompressionStream === 'undefined') return null
      bytes = await pipeThrough(bytes, new DecompressionStream('deflate-raw') as TransformStream<Uint8Array, Uint8Array>)
    } else if (kind !== 'b') {
      return null
    }
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

export function readDocFromLocationHash(): string | null {
  const hash = window.location.hash
  if (!hash.startsWith('#doc=')) return null
  return hash.slice(5)
}

export function removeDocFromLocationHash(): void {
  if (window.location.hash.startsWith('#doc=')) {
    history.replaceState(null, '', window.location.pathname + window.location.search)
  }
}
