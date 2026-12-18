import assert from 'node:assert/strict'
import { runPluginIntel } from '../src/runner.ts'
import { markets } from '../src/types.ts'

const nativeFetch = globalThis.fetch
const statuses = new Map<string, number>()
globalThis.fetch = async (url, init) => {
  const response = await nativeFetch(url, init)
  const host = new URL(response.url).hostname
  statuses.set(host, response.status)
  console.log(host, 'HTTP', response.status)
  return response
}
const result = await runPluginIntel({ maxItemsPerMarketplace: 5 })
console.log(result.stats, result.warnings)
assert.deepEqual(result.warnings, [])
assert.equal(statuses.size, 3)
for (const status of statuses.values()) assert.equal(status, 200)
for (const m of markets) assert.equal(result.stats.byMarketplace[m], 5)
for (const row of result.records) {
  assert.ok(row.name && row.pluginId && row.marketplaceUrl && Number.isFinite(Date.parse(row.fetchedAt)))
  if (row.lastUpdatedAt) assert.ok(Number.isFinite(Date.parse(row.lastUpdatedAt)))
  for (const value of Object.values(row)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value))
    if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Invalid Date/)
  }
}
console.log(
  JSON.stringify(
    result.records.find((r) => r.marketplace === 'wordpress'),
    null,
    2,
  ),
)
