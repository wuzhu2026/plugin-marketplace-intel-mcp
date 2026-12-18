export async function fetchJsonWithRetry<T = unknown>(
  url: string | URL,
  init: RequestInit = {},
  { timeoutMs = 12000, maxRetries = 2 } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController()
    const abort = () => controller.abort()
    const timer = setTimeout(abort, timeoutMs)
    init.signal?.addEventListener('abort', abort)
    if (init.signal?.aborted) abort()
    let delay = 500 * 2 ** attempt
    let retry = true
    try {
      const res = await fetch(url, { ...init, signal: controller.signal })
      if (res.ok) return (await res.json()) as T
      retry = res.status === 429 || res.status >= 500
      const after = res.headers.get('retry-after')
      if (after) {
        const ms = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now()
        if (Number.isFinite(ms)) delay = Math.max(delay, ms)
        if (delay > timeoutMs) retry = false
      }
      await res.body?.cancel()
      throw new Error('HTTP ' + res.status + ' ' + new URL(url).pathname)
    } catch (error) {
      if (!retry || attempt >= maxRetries || init.signal?.aborted) throw error
    } finally {
      clearTimeout(timer)
      init.signal?.removeEventListener('abort', abort)
    }
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
}

export async function mapWithConcurrency<T, U>(
  items: T[],
  concurrency = 4,
  fn: (item: T, index: number) => Promise<U>,
): Promise<U[]> {
  const out: U[] = []
  let next = 0
  async function worker() {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i], i)
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(items.length, Math.max(1, concurrency || 4)) }, worker),
  )
  return out
}

export function iso(raw?: string | null): string | null {
  return raw && Number.isFinite(Date.parse(raw)) ? new Date(raw).toISOString() : null
}
export function parseWordPressDate(raw: string): string | null {
  const m = raw?.trim().match(/^(\d{4}-\d\d-\d\d) (\d{1,2}):(\d\d)(am|pm) GMT$/i)
  if (!m || +m[2] < 1 || +m[2] > 12) return null
  const h = (+m[2] % 12) + (m[4].toLowerCase() === 'pm' ? 12 : 0)
  const date = iso(m[1] + 'T' + String(h).padStart(2, '0') + ':' + m[3] + ':00Z')
  return date?.startsWith(m[1]) ? date : null
}
const entities: Record<string, string> = {
  amp: '&',
  hellip: '…',
  quot: '"',
  lt: '<',
  gt: '>',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
}
export function stripHtmlAndDecode(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, key: string) => {
      if (!key.startsWith('#')) return Object.hasOwn(entities, key) ? entities[key] : all
      const n = Number(key.slice(1).replace(/^x/i, '0x'))
      return n <= 0x10ffff ? String.fromCodePoint(n) : all
    })
    .replace(/\s+/g, ' ')
    .trim()
}
export function daysBetween(date: string | null, now: Date): number | null {
  const days = date ? (now.getTime() - Date.parse(date)) / 86400000 : NaN
  return Number.isFinite(days) ? Math.max(0, Math.floor(days)) : null
}
export function metric(n: unknown): number | null {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}
export function roundTo(n: number | null, digits = 2): number | null {
  if (n === null || !Number.isFinite(n)) return null
  const factor = 10 ** digits
  return Math.round(n * factor) / factor
}
export function timestamps(raw: string | null | undefined, now: Date) {
  const lastUpdatedAt = iso(raw)
  return {
    lastUpdatedAt,
    daysSinceLastUpdate: daysBetween(lastUpdatedAt, now),
    detailEnriched: false,
    fetchedAt: now.toISOString(),
    acquisitionLeadScore: 0,
    acquisitionSignals: [] as string[],
  }
}
