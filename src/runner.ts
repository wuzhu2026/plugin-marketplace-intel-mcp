import { markets, sorts } from './types.ts'
import type { ActorInput, Adapter, Marketplace, PluginIntelRecord, RunSummary } from './types.ts'
import { atlassian } from './adapters/atlassian.ts'
import { vscode } from './adapters/vscode.ts'
import { wordpress } from './adapters/wordpress.ts'
import { scoreAndMatch } from './scoring.ts'

const adapters = { atlassian, vscode, wordpress }
export function normalizeInput(raw: Partial<ActorInput> = {}): ActorInput {
  const clamp = (n: number | undefined, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) =>
    n === undefined || !Number.isFinite(n) ? fallback : Math.max(min, Math.min(max, n))
  return {
    marketplaces: Array.isArray(raw.marketplaces)
      ? [...new Set(raw.marketplaces.filter((m) => markets.includes(m)))]
      : [...markets],
    query: typeof raw.query === 'string' ? raw.query.trim() : '',
    sortBy: raw.sortBy && sorts.includes(raw.sortBy) ? raw.sortBy : 'popular',
    maxItemsPerMarketplace: Math.floor(clamp(raw.maxItemsPerMarketplace, 20, 1, 100)),
    minInstalls: Math.floor(clamp(raw.minInstalls)),
    minRating: clamp(raw.minRating, 0, 0, 5),
    minDaysSinceUpdate: Math.floor(clamp(raw.minDaysSinceUpdate)),
    pricingFilter:
      raw.pricingFilter === 'free' || raw.pricingFilter === 'paid' ? raw.pricingFilter : 'all',
    enrichDetails: raw.enrichDetails === true,
    excludeBigVendors: raw.excludeBigVendors === true,
  }
}

export async function runPluginIntel(
  raw: Partial<ActorInput> = {},
  overrides: Partial<Record<Marketplace, Adapter>> = {},
  now = new Date(),
): Promise<RunSummary> {
  const input = normalizeInput(raw)
  const stats: RunSummary['stats'] = { fetched: 0, returned: 0, byMarketplace: {} }
  const batches = await Promise.all(
    input.marketplaces.map(async (m) => {
      stats.byMarketplace[m] = 0
      try {
        const result = await (overrides[m] ?? adapters[m])(input, now)
        const records: PluginIntelRecord[] = []
        for (const row of result.records) {
          if (records.length >= input.maxItemsPerMarketplace) break
          const matched = scoreAndMatch(row, input, now)
          if (matched) records.push(matched)
        }
        stats.fetched += result.fetchedCount ?? result.records.length
        stats.byMarketplace[m] = records.length
        return { records, warnings: result.warnings }
      } catch (error) {
        return { records: [], warnings: [m + ': ' + String(error)] }
      }
    }),
  )
  const records = batches.flatMap((b) => b.records)
  const key = (r: PluginIntelRecord) =>
    ({
      popular: r.activeInstalls,
      trending: r.installTrend30d,
      rating: r.ratingAvg,
      recently_updated: r.lastUpdatedAt ? Date.parse(r.lastUpdatedAt) : null,
      acquisition_score: r.acquisitionLeadScore,
    })[input.sortBy] ?? -Infinity
  records.sort((a, b) => key(b) - key(a) || (b.activeInstalls ?? 0) - (a.activeInstalls ?? 0))
  stats.returned = records.length
  return { records, warnings: batches.flatMap((b) => b.warnings), stats }
}
