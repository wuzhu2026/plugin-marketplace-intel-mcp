import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  daysBetween,
  fetchJsonWithRetry,
  mapWithConcurrency,
  parseWordPressDate,
  stripHtmlAndDecode,
} from '../src/utils.ts'
import { mapAtlassian, atlassian } from '../src/adapters/atlassian.ts'
import { mapVSCode } from '../src/adapters/vscode.ts'
import { mapWordPress } from '../src/adapters/wordpress.ts'
import { computeAcquisitionScore as score } from '../src/scoring.ts'
import { normalizeInput, runPluginIntel } from '../src/runner.ts'
import { billingBatches } from '../src/billing.ts'
import type { Adapter, PluginIntelRecord } from '../src/types.ts'

const now = new Date('2026-12-18T14:29:00Z')
const addon = {
  key: 'demo',
  name: 'Demo',
  _links: { alternate: { href: '/apps/demo' } },
  _embedded: {
    distribution: { totalInstalls: 10000 },
    reviews: { averageStars: 4, count: 50 },
    vendor: { name: 'Studio' },
    version: {
      name: '1',
      paymentModel: 'atlassian',
      release: { date: '2023-01-01' },
      deployment: { cloud: true, dataCenter: true, server: false },
    },
  },
}
const wp = {
  name: 'Foo &amp; Bar',
  slug: 'foo',
  author: '<a href="/">A &#038; B</a>',
  rating: 90,
  num_ratings: 150,
  active_installs: 1000,
  last_updated: '2026-12-08 2:29pm GMT',
  support_threads: 10,
  support_threads_resolved: 7,
}
const a = mapAtlassian(addon, now)
const w = mapWordPress(wp, now)
const v = mapVSCode(
  {
    publisher: {
      publisherName: 'ms',
      displayName: 'Microsoft',
      domain: 'https://microsoft.com',
      isDomainVerified: true,
    },
    extensionName: 'python',
    statistics: ['install', 'averagerating', 'ratingcount', 'trendingmonthly'].map(
      (statisticName, i) => ({ statisticName, value: [1e6, 4.8, 300, 1.3][i] }),
    ),
    versions: [
      {
        version: '2',
        properties: ['Links.GitHub', 'Links.Support', 'Content.Pricing'].map((key, i) => ({
          key: 'Microsoft.VisualStudio.Services.' + key,
          value: ['https://github.com/ms/python', 'https://example.org', 'Free+'][i],
        })),
      },
    ],
  },
  now,
)

test('WordPress UTC noon, midnight, single digit hour and invalid dates', () => {
  for (const [hour, expected] of [
    ['12am', '00'],
    ['12pm', '12'],
    ['2pm', '14'],
    ['9am', '09'],
  ]) {
    assert.equal(
      parseWordPressDate('2026-12-08 ' + hour.replace(/(am|pm)/, ':29$1') + ' GMT'),
      '2026-12-08T' + expected + ':29:00.000Z',
    )
  }
  for (const raw of ['invalid', '2026-02-30 1:00am GMT', '2026-01-01 0:00pm GMT'])
    assert.equal(parseWordPressDate(raw), null)
  assert.equal(daysBetween(null, now), null)
  assert.equal(daysBetween('invalid', now), null)
  assert.equal(daysBetween('2027-01-01', now), 0)
})
test('HTML and entities', () => {
  assert.equal(
    stripHtmlAndDecode('<b>A</b> &amp; &hellip; &#038; &#8217; &quot; &lt; &gt; &#x41;'),
    'A & … & ’ " < > A',
  )
})
test('Atlassian deployments, commercial models and detail precedence', () => {
  assert.deepEqual(a.hostingType, ['cloud', 'datacenter'])
  assert.equal(a.pricingModel, 'paid_via_marketplace')
  assert.equal(a.activeInstalls, 10000)
  assert.equal(a.marketplaceUrl, 'https://marketplace.atlassian.com/apps/demo')
  const detail = mapAtlassian(addon, now, {
    ...addon,
    lastModified: '2025-01-01',
    vendorLinks: { homepage: 'home', documentation: 'docs', source: 'repo' },
  })
  assert.deepEqual(
    [
      detail.vendorWebsite,
      detail.supportUrl,
      detail.repositoryUrl,
      detail.lastUpdatedAt,
      detail.detailEnriched,
    ],
    ['home', 'docs', 'repo', '2025-01-01T00:00:00.000Z', true],
  )
  for (const [paymentModel, expected] of [
    ['vendor', 'paid_via_vendor'],
    ['free', 'free'],
  ])
    assert.equal(
      mapAtlassian({ ...addon, _embedded: { version: { paymentModel } } }, now).pricingModel,
      expected,
    )
})
test('VS Code properties, publisher and statistics', () => {
  assert.deepEqual(
    [v.pluginId, v.vendorWebsite, v.vendorDomainVerified, v.repositoryUrl, v.supportUrl, v.pricingModel],
    [
      'ms.python',
      'https://microsoft.com',
      true,
      'https://github.com/ms/python',
      'https://example.org',
      'freemium',
    ],
  )
  assert.deepEqual(
    [v.activeInstalls, v.ratingAvg, v.ratingCount, v.installTrend30d],
    [1e6, 4.8, 300, 1.3],
  )
})
test('WordPress normalized stars, support and text', () => {
  assert.deepEqual(
    [w.name, w.vendorName, w.ratingAvg, w.supportResolutionRate, w.daysSinceLastUpdate],
    ['Foo & Bar', 'A & B', 4.5, 0.7, 10],
  )
  assert.equal(mapWordPress({ ...wp, support_threads: 0 }, now).supportResolutionRate, null)
})
test('volume and dormancy thresholds, vote confidence and contact signals', () => {
  for (const [activeInstalls, points] of [
    [99, 0],
    [100, 5],
    [1000, 15],
    [10000, 25],
    [100000, 32],
    [1e6, 35],
  ])
    assert.equal(score({ activeInstalls }, now).score, points)
  for (const [daysSinceLastUpdate, points] of [
    [89, 0],
    [180, 10],
    [365, 20],
    [730, 25],
  ]) {
    const result = score({ daysSinceLastUpdate }, now)
    assert.equal(result.score, points)
    if (points) assert.deepEqual(result.signals, ['DORMANT_' + daysSinceLastUpdate + 'D+'])
  }
  assert.ok(score({ ratingAvg: 5, ratingCount: 1 }, now).score < 3)
  const max = score(
    { ...a, activeInstalls: 1e6, ratingAvg: 5, ratingCount: 10000, repositoryUrl: 'repo' },
    now,
  )
  assert.equal(max.score, 100)
  assert.deepEqual(max.signals, ['DORMANT_730D+', 'INDEPENDENT_VENDOR', 'CONTACTABLE', 'MONETIZED'])
})
test('enterprise cap and name boundaries', () => {
  for (const vendorName of [
    'Microsoft Corp',
    'Atlassian',
    'Google',
    'Meta',
    'Amazon',
    'Automattic',
    'GitHub',
    'Red Hat',
    'JetBrains',
    'HashiCorp',
    'Oracle',
    'Salesforce',
    'Cisco',
    'IBM',
  ]) {
    const result = score({ ...a, vendorName }, now)
    assert.ok(result.isBigVendor && result.signals.includes('ENTERPRISE_GIANT_VENDOR'))
    assert.equal(result.score, 25)
  }
  assert.equal(score({ vendorName: 'Metaphor' }, now).isBigVendor, false)
})
const fixture =
  (...records: PluginIntelRecord[]): Adapter =>
  async () => ({ records, warnings: [] })
const sources = { atlassian: fixture(a), vscode: fixture(v), wordpress: fixture(w) }
test('normalize bounds, deduplicate and filter before ranking', async () => {
  assert.equal(normalizeInput({ maxItemsPerMarketplace: 0 }).maxItemsPerMarketplace, 1)
  assert.equal(normalizeInput({ maxItemsPerMarketplace: 500 }).maxItemsPerMarketplace, 100)
  assert.deepEqual(normalizeInput({ marketplaces: ['wordpress', 'wordpress'] }).marketplaces, [
    'wordpress',
  ])
  for (const [input, expected] of [
    [{ sortBy: 'acquisition_score' }, ['demo', 'foo', 'ms.python']],
    [{ pricingFilter: 'paid', excludeBigVendors: true }, ['demo']],
    [{ pricingFilter: 'free' }, ['foo']],
    [{ minDaysSinceUpdate: 365 }, ['demo']],
    [{ minInstalls: 10001 }, ['ms.python']],
    [{ minRating: 4.5 }, ['ms.python', 'foo']],
    [{ sortBy: 'recently_updated' }, ['foo', 'demo', 'ms.python']],
  ] as const)
    assert.deepEqual(
      (await runPluginIntel(input, sources, now)).records.map((r) => r.pluginId),
      expected,
    )
})
test('single source failure is isolated and a retry can succeed', async () => {
  const result = await runPluginIntel(
    {},
    {
      ...sources,
      vscode: async () => {
        throw Error('offline')
      },
    },
    now,
  )
  assert.match(result.warnings[0], /vscode.*offline/)
  assert.equal(result.stats.returned, 2)
  assert.equal((await runPluginIntel({}, sources, now)).records.length, 3)
})
test('detail HTTP failure retains the standard row', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: URL | string) =>
    String(url).includes('addons?')
      ? Response.json({ _embedded: { addons: [addon] } })
      : new Response(null, { status: 404 }),
  )
  const result = await atlassian(normalizeInput({ enrichDetails: true }), now)
  assert.deepEqual(result.records, [a])
  assert.match(result.warnings[0], /404/)
})
test('bounded workers preserve input order', async () => {
  let active = 0,
    peak = 0
  const items = [4, 3, 2, 1, 2, 3]
  assert.deepEqual(
    await mapWithConcurrency(items, undefined, async (n) => {
      peak = Math.max(peak, ++active)
      await new Promise((r) => setTimeout(r, n))
      active--
      return n
    }),
    items,
  )
  assert.equal(peak, 4)
})
test('429 and 5xx retry, timeout aborts', async (t) => {
  let calls = 0
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    ++calls === 3
      ? Response.json({ ok: true })
      : new Response(null, { status: calls === 1 ? 429 : 503 }),
  )
  assert.deepEqual(await fetchJsonWithRetry('https://example.org'), { ok: true })
  mock.mock.mockImplementation(
    (_url: unknown, init: RequestInit = {}) =>
      new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(Error('timeout')))),
  )
  await assert.rejects(
    fetchJsonWithRetry('https://example.org', {}, { timeoutMs: 5, maxRetries: 0 }),
    /timeout/,
  )
})
test('PPE batches preserve order, never charge empty results, match dataset schema', () => {
  assert.deepEqual([...billingBatches([])], [])
  const rows = [w, v, { ...a, detailEnriched: true }, a]
  const batches = [...billingBatches(rows)]
  assert.deepEqual(
    batches.map((b) => [b.eventName, b.rows.length]),
    [
      ['plugin-record', 2],
      ['acquisition-enriched-detail', 1],
      ['plugin-record', 1],
    ],
  )
  assert.deepEqual(
    batches.flatMap((b) => b.rows),
    rows,
  )
  const schema = JSON.parse(readFileSync('.actor/dataset_schema.json', 'utf8'))
  for (const row of rows) assert.deepEqual(Object.keys(row).sort(), schema.fields.required.sort())
})
test('Atlassian search and browse parameters are mutually exclusive', async (t) => {
  const urls: URL[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    urls.push(new URL(url))
    return Response.json({ _embedded: { addons: [] } })
  })
  for (const query of ['git & jira', ''])
    await atlassian(normalizeInput({ query, sortBy: 'rating' }), now)
  assert.equal(urls[0].searchParams.get('text'), 'git & jira')
  assert.equal(urls[0].searchParams.has('filter'), false)
  assert.equal(urls[1].searchParams.get('filter'), 'highest-rated')
  assert.equal(urls[1].searchParams.has('text'), false)
})
