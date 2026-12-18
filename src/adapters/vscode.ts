import type { Adapter, PluginIntelRecord } from '../types.ts'
import { hasActiveFilters, scoreAndMatch } from '../scoring.ts'
import { fetchJsonWithRetry, metric, roundTo, timestamps } from '../utils.ts'

interface Extension {
  publisher: { publisherName: string; displayName?: string; domain?: string; isDomainVerified?: boolean }
  extensionName: string
  displayName?: string
  shortDescription?: string
  categories?: string[]
  lastUpdated?: string
  statistics?: { statisticName: string; value: number }[]
  versions?: { version: string; properties?: { key: string; value: string }[] }[]
}
export function mapVSCode(x: Extension, now: Date): PluginIntelRecord {
  const p = x.publisher
  const pluginId = p.publisherName + '.' + x.extensionName
  const v = x.versions?.[0]
  const prop = (suffix: string) => v?.properties?.find((k) => k.key.endsWith(suffix))?.value || null
  const stat = (key: string) => x.statistics?.find((s) => s.statisticName === key)?.value
  const pricing = prop('Content.Pricing')?.toLowerCase()
  const trend = stat('trendingmonthly')
  return {
    marketplace: 'vscode',
    pluginId,
    name: x.displayName || x.extensionName,
    tagline: x.shortDescription || '',
    categories: x.categories ?? [],
    vendorName: p.displayName || p.publisherName,
    vendorDomainVerified: p.isDomainVerified ?? null,
    vendorWebsite: p.domain || prop('Links.Learn'),
    supportUrl: prop('Links.Support'),
    repositoryUrl: prop('Links.Source') || prop('Links.GitHub'),
    activeInstalls: metric(stat('install')),
    installTrend30d: roundTo(trend !== undefined && Number.isFinite(trend) ? trend : null, 2),
    ratingAvg: roundTo(metric(stat('averagerating')), 2),
    ratingCount: metric(stat('ratingcount')),
    supportResolutionRate: null,
    pricingModel:
      pricing === 'free'
        ? 'free'
        : pricing === 'paid'
          ? 'paid_via_marketplace'
          : pricing === 'freemium' || pricing === 'free+'
            ? 'freemium'
            : 'unknown',
    hostingType: ['vscode'],
    latestVersion: v?.version ?? null,
    marketplaceUrl:
      'https://marketplace.visualstudio.com/items?itemName=' + encodeURIComponent(pluginId),
    ...timestamps(x.lastUpdated, now),
  }
}
export const vscode: Adapter = async (input, now) => {
  const criteria = [{ filterType: 8, value: 'Microsoft.VisualStudio.Code' }]
  if (input.query) criteria.push({ filterType: 10, value: input.query })
  const sortBy = { popular: 4, trending: 7, rating: 6, recently_updated: 1, acquisition_score: 4 }[
    input.sortBy
  ]
  const filtered = hasActiveFilters(input)
  const pageSize = filtered ? 50 : input.maxItemsPerMarketplace
  const maxPages = filtered ? 5 : 1
  const records: PluginIntelRecord[] = []
  let fetchedCount = 0

  for (let pageNumber = 1; pageNumber <= maxPages && records.length < input.maxItemsPerMarketplace; pageNumber++) {
    const data = await fetchJsonWithRetry<{ results?: { extensions?: Extension[] }[] }>(
      'https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json;api-version=7.1-preview.1',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          flags: 950,
          filters: [{ criteria, pageNumber, pageSize, sortBy, sortOrder: 2 }],
        }),
      },
    )
    const extensions = data.results?.[0]?.extensions ?? []
    fetchedCount += extensions.length
    for (const x of extensions) {
      if (records.length >= input.maxItemsPerMarketplace) break
      const mapped = mapVSCode(x, now)
      if (!filtered || scoreAndMatch(mapped, input, now)) records.push(mapped)
    }
    if (extensions.length < pageSize) break
  }

  return { records, warnings: [], fetchedCount }
}
