import type { Adapter, PluginIntelRecord } from '../types.ts'
import { hasActiveFilters, scoreAndMatch } from '../scoring.ts'
import {
  fetchJsonWithRetry,
  metric,
  parseWordPressDate,
  roundTo,
  stripHtmlAndDecode,
  timestamps,
} from '../utils.ts'

interface Plugin {
  slug: string
  name: string
  short_description?: string
  author?: string
  homepage?: string
  tags?: Record<string, string>
  active_installs?: number
  rating?: number
  num_ratings?: number
  support_threads?: number
  support_threads_resolved?: number
  version?: string
  last_updated?: string
}
export function mapWordPress(p: Plugin, now: Date): PluginIntelRecord {
  const total = metric(p.support_threads),
    resolved = metric(p.support_threads_resolved)
  const rating = metric(p.rating)
  return {
    marketplace: 'wordpress',
    pluginId: p.slug,
    name: stripHtmlAndDecode(p.name),
    tagline: stripHtmlAndDecode(p.short_description || ''),
    categories: Object.values(p.tags || {}).map(stripHtmlAndDecode),
    vendorName: stripHtmlAndDecode(p.author || ''),
    vendorWebsite: p.homepage || null,
    vendorDomainVerified: null,
    supportUrl: 'https://wordpress.org/support/plugin/' + p.slug + '/',
    repositoryUrl: null,
    activeInstalls: metric(p.active_installs),
    installTrend30d: null,
    ratingAvg: roundTo(rating === null ? null : rating / 20, 2),
    ratingCount: metric(p.num_ratings),
    supportResolutionRate: roundTo(total && resolved !== null ? resolved / total : null, 4),
    pricingModel: 'free',
    hostingType: ['wordpress'],
    latestVersion: p.version ?? null,
    marketplaceUrl: 'https://wordpress.org/plugins/' + p.slug + '/',
    ...timestamps(parseWordPressDate(p.last_updated || ''), now),
  }
}
export const wordpress: Adapter = async (input, now) => {
  const filtered = hasActiveFilters(input)
  const pageSize = filtered ? 50 : input.maxItemsPerMarketplace
  const maxPages = filtered ? 5 : 1
  const records: PluginIntelRecord[] = []
  let fetchedCount = 0

  for (let page = 1; page <= maxPages && records.length < input.maxItemsPerMarketplace; page++) {
    const params = new URLSearchParams({
      action: 'query_plugins',
      'request[per_page]': String(pageSize),
      'request[page]': String(page),
    })
    if (input.query) params.set('request[search]', input.query)
    else
      params.set(
        'request[browse]',
        input.sortBy === 'recently_updated'
          ? 'updated'
          : input.sortBy === 'trending'
            ? 'featured'
            : 'popular',
      )
    for (const field of [
      'active_installs',
      'homepage',
      'ratings',
      'short_description',
      'tags',
      'last_updated',
      'support_threads',
      'support_threads_resolved',
    ])
      params.set('request[fields][' + field + ']', '1')
    params.set('request[fields][description]', '0')
    const data = await fetchJsonWithRetry<{ plugins?: Plugin[] }>(
      'https://api.wordpress.org/plugins/info/1.2/?' + params,
    )
    const plugins = data.plugins ?? []
    fetchedCount += plugins.length
    for (const p of plugins) {
      if (records.length >= input.maxItemsPerMarketplace) break
      const mapped = mapWordPress(p, now)
      if (!filtered || scoreAndMatch(mapped, input, now)) records.push(mapped)
    }
    if (plugins.length < pageSize) break
  }

  return { records, warnings: [], fetchedCount }
}
