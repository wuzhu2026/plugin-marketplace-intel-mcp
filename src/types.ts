export const markets = ['atlassian', 'vscode', 'wordpress'] as const
export type Marketplace = (typeof markets)[number]
export const sorts = ['popular', 'trending', 'rating', 'recently_updated', 'acquisition_score'] as const
export interface ActorInput {
  marketplaces: Marketplace[]
  query: string
  sortBy: (typeof sorts)[number]
  maxItemsPerMarketplace: number
  minInstalls: number
  minRating: number
  minDaysSinceUpdate: number
  pricingFilter: 'all' | 'free' | 'paid'
  enrichDetails: boolean
  excludeBigVendors: boolean
}
export interface PluginIntelRecord {
  marketplace: Marketplace
  pluginId: string
  name: string
  tagline: string
  categories: string[]
  vendorName: string
  vendorDomainVerified: boolean | null
  vendorWebsite: string | null
  supportUrl: string | null
  repositoryUrl: string | null
  activeInstalls: number | null
  installTrend30d: number | null
  ratingAvg: number | null
  ratingCount: number | null
  supportResolutionRate: number | null
  pricingModel: 'paid_via_marketplace' | 'paid_via_vendor' | 'free' | 'freemium' | 'unknown'
  hostingType: string[]
  latestVersion: string | null
  lastUpdatedAt: string | null
  daysSinceLastUpdate: number | null
  acquisitionLeadScore: number
  acquisitionSignals: string[]
  marketplaceUrl: string
  fetchedAt: string
  detailEnriched: boolean
}
export interface MarketplaceAdapterResult {
  records: PluginIntelRecord[]
  warnings: string[]
  fetchedCount?: number
}
export type Adapter = (input: ActorInput, now: Date) => Promise<MarketplaceAdapterResult>
export interface RunSummary extends MarketplaceAdapterResult {
  stats: { fetched: number; returned: number; byMarketplace: Partial<Record<Marketplace, number>> }
}
