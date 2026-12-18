import type { Adapter, PluginIntelRecord } from '../types.ts'
import { hasActiveFilters, scoreAndMatch } from '../scoring.ts'
import { fetchJsonWithRetry, mapWithConcurrency, metric, roundTo, timestamps } from '../utils.ts'

const base = 'https://marketplace.atlassian.com'
type Links = Partial<
  Record<
    | 'homepage'
    | 'learnMore'
    | 'purchase'
    | 'support'
    | 'supportTicketSystem'
    | 'issueTracker'
    | 'source'
    | 'documentation',
    string
  >
>
function validLink(url?: string | null): string | null {
  const clean = url?.trim()
  return clean && !/^(null|undefined|none)$/i.test(clean) ? clean : null
}
interface Addon {
  key: string
  name: string
  tagLine?: string
  summary?: string
  lastModified?: string
  vendorLinks?: Links
  _links?: { alternate?: { href: string } }
  _embedded?: {
    vendor?: { name: string }
    categories?: { name: string }[]
    distribution?: { totalInstalls: number }
    reviews?: { averageStars: number; count: number }
    version?: {
      name?: string
      paymentModel?: string
      release?: { date: string }
      vendorLinks?: Links
      deployment?: { cloud?: boolean; dataCenter?: boolean; server?: boolean }
    }
  }
}
export function mapAtlassian(a: Addon, now: Date, detail?: Addon): PluginIntelRecord {
  const e = a._embedded
  const v = e?.version
  const d = v?.deployment
  const links = {
    ...v?.vendorLinks,
    ...a.vendorLinks,
    ...detail?._embedded?.version?.vendorLinks,
    ...detail?.vendorLinks,
  }
  const pricing = v?.paymentModel
  return {
    marketplace: 'atlassian',
    pluginId: a.key,
    name: a.name,
    tagline: a.tagLine || a.summary || '',
    categories: e?.categories?.map((c) => c.name) ?? [],
    vendorName: e?.vendor?.name ?? '',
    vendorDomainVerified: null,
    vendorWebsite:
      validLink(links.homepage) ||
      validLink(links.learnMore) ||
      validLink(links.purchase) ||
      validLink(links.documentation),
    supportUrl:
      validLink(links.support) ||
      validLink(links.supportTicketSystem) ||
      validLink(links.issueTracker) ||
      validLink(links.documentation),
    repositoryUrl: validLink(links.source),
    activeInstalls: metric(e?.distribution?.totalInstalls),
    installTrend30d: null,
    ratingAvg: roundTo(metric(e?.reviews?.averageStars), 2),
    ratingCount: metric(e?.reviews?.count),
    supportResolutionRate: null,
    pricingModel:
      pricing === 'atlassian'
        ? 'paid_via_marketplace'
        : pricing === 'vendor'
          ? 'paid_via_vendor'
          : pricing === 'free'
            ? 'free'
            : 'unknown',
    hostingType: [d?.cloud && 'cloud', d?.dataCenter && 'datacenter', d?.server && 'server'].filter(
      (x): x is string => !!x,
    ),
    latestVersion: v?.name ?? null,
    marketplaceUrl: new URL(a._links?.alternate?.href || '/plugins/' + a.key, base).href,
    ...timestamps(detail?.lastModified || a.lastModified || v?.release?.date, now),
    detailEnriched: !!detail,
  }
}
export const atlassian: Adapter = async (input, now) => {
  const filter = {
    popular: 'popular',
    rating: 'highest-rated',
    recently_updated: 'recent',
    trending: 'trending',
    acquisition_score: 'popular',
  }[input.sortBy]
  const url = base + '/rest/2/addons'
  const filtered = hasActiveFilters(input)
  const pageSize = Math.min(50, filtered ? 50 : input.maxItemsPerMarketplace)
  const maxPages = filtered ? 5 : Math.ceil(input.maxItemsPerMarketplace / pageSize)
  const candidates: Addon[] = []
  let fetchedCount = 0

  for (let page = 0; page < maxPages && candidates.length < input.maxItemsPerMarketplace; page++) {
    const params = new URLSearchParams({
      limit: String(pageSize),
      offset: String(page * pageSize),
      withVersion: 'true',
    })
    if (input.query) params.set('text', input.query)
    else params.set('filter', filter)
    const data = await fetchJsonWithRetry<{ _embedded?: { addons?: Addon[] } }>(url + '?' + params)
    const addons = data._embedded?.addons ?? []
    fetchedCount += addons.length
    for (const a of addons) {
      if (candidates.length >= input.maxItemsPerMarketplace) break
      if (!filtered || scoreAndMatch(mapAtlassian(a, now), input, now)) {
        candidates.push(a)
      }
    }
    if (addons.length < pageSize) break
  }

  const warnings: string[] = []
  const records = await mapWithConcurrency(candidates, 4, async (a) => {
    let detail: Addon | undefined
    if (input.enrichDetails) {
      try {
        detail = await fetchJsonWithRetry<Addon>(
          url + '/' + encodeURIComponent(a.key) + '?withVersion=true',
        )
      } catch (error) {
        warnings.push('atlassian ' + a.key + ' detail: ' + error)
      }
    }
    return mapAtlassian(a, now, detail)
  })
  return { records, warnings, fetchedCount }
}
