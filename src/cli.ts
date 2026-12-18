import { parseArgs } from 'node:util'
import { markets, sorts } from './types.ts'
import type { ActorInput, Marketplace } from './types.ts'
import { runPluginIntel } from './runner.ts'

const str = { type: 'string' } as const
const flag = { type: 'boolean' } as const
const { values: v } = parseArgs({
  options: {
    query: str,
    marketplaces: str,
    sort: str,
    limit: str,
    'min-installs': str,
    'min-days': str,
    'min-rating': str,
    pricing: str,
    enrich: flag,
    'exclude-big': flag,
    json: flag,
  },
})
const selected = v.marketplaces?.split(',').map((x) => x.trim()) as Marketplace[] | undefined
const sortBy = v.sort as ActorInput['sortBy'] | undefined
const pricingFilter = v.pricing as ActorInput['pricingFilter'] | undefined
if (
  selected?.some((m) => !markets.includes(m)) ||
  (sortBy && !sorts.includes(sortBy)) ||
  (pricingFilter && !['all', 'free', 'paid'].includes(pricingFilter))
)
  throw Error('Invalid marketplace, sort or pricing')
function numeric(value?: string) {
  if (value === undefined) return
  if (!Number.isFinite(Number(value))) throw Error('Invalid number: ' + value)
  return Number(value)
}
const result = await runPluginIntel({
  query: v.query,
  marketplaces: selected,
  sortBy,
  pricingFilter,
  maxItemsPerMarketplace: numeric(v.limit),
  minInstalls: numeric(v['min-installs']),
  minDaysSinceUpdate: numeric(v['min-days']),
  minRating: numeric(v['min-rating']),
  enrichDetails: v.enrich,
  excludeBigVendors: v['exclude-big'],
})
if (v.json) console.log(JSON.stringify(result, null, 2))
else {
  console.table(result.records, [
    'marketplace',
    'pluginId',
    'activeInstalls',
    'ratingAvg',
    'daysSinceLastUpdate',
    'acquisitionLeadScore',
  ])
  console.log(result.stats)
  for (const warning of result.warnings) console.warn(warning)
}
