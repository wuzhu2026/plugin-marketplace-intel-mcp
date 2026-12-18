import type { ActorInput, PluginIntelRecord } from './types.ts'
import { daysBetween } from './utils.ts'

const giants =
  /\b(microsoft|atlassian|google|meta|amazon|automattic|github|red\s*hat|jetbrains|hashicorp|oracle|salesforce|cisco|ibm|wordpress\s+contributors|wordpress\.org)\b/i
export function computeAcquisitionScore(record: Partial<PluginIntelRecord>, now: Date) {
  const installs = record.activeInstalls ?? 0
  const size =
    installs >= 1e6
      ? 35
      : installs >= 1e5
        ? 32
        : installs >= 1e4
          ? 25
          : installs >= 1000
            ? 15
            : installs >= 100
              ? 5
              : 0
  const votes = Math.max(0, record.ratingCount ?? 0)
  const quality = (Math.min(5, record.ratingAvg ?? 0) * 5 * votes) / (votes + 20)
  const days = daysBetween(record.lastUpdatedAt ?? null, now) ?? record.daysSinceLastUpdate ?? 0
  const signals: string[] = []
  const tier = days >= 730 ? 730 : days >= 365 ? 365 : days >= 180 ? 180 : 0
  if (tier) signals.push('DORMANT_' + tier + 'D+')
  let score = size + quality + (tier === 730 ? 25 : tier === 365 ? 20 : tier === 180 ? 10 : 0)
  const vendor = record.vendorName?.trim()
  const isBigVendor = giants.test(vendor || '')
  if (isBigVendor) signals.push('ENTERPRISE_GIANT_VENDOR')
  else if (vendor) {
    score += 8
    signals.push('INDEPENDENT_VENDOR')
  }
  if (record.vendorWebsite || record.supportUrl || record.repositoryUrl) {
    score += 4
    signals.push('CONTACTABLE')
  }
  if (record.pricingModel?.startsWith('paid_') || record.pricingModel === 'freemium') {
    score += 3
    signals.push('MONETIZED')
  }
  return {
    score: Math.max(0, Math.min(isBigVendor ? 25 : 100, Math.round(score))),
    signals,
    isBigVendor,
  }
}

export function hasActiveFilters(input: ActorInput): boolean {
  return (
    input.excludeBigVendors ||
    input.minInstalls > 0 ||
    input.minRating > 0 ||
    input.minDaysSinceUpdate > 0 ||
    input.pricingFilter !== 'all'
  )
}

export function scoreAndMatch(
  row: PluginIntelRecord,
  input: ActorInput,
  now: Date,
): PluginIntelRecord | null {
  const { score, signals, isBigVendor } = computeAcquisitionScore(row, now)
  if (
    (input.excludeBigVendors && isBigVendor) ||
    (row.activeInstalls ?? 0) < input.minInstalls ||
    (row.ratingAvg ?? 0) < input.minRating ||
    (row.daysSinceLastUpdate ?? 0) < input.minDaysSinceUpdate ||
    (input.pricingFilter === 'free' && row.pricingModel !== 'free') ||
    (input.pricingFilter === 'paid' && !signals.includes('MONETIZED'))
  )
    return null
  return { ...row, acquisitionLeadScore: score, acquisitionSignals: signals }
}
