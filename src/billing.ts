import type { PluginIntelRecord } from './types.ts'
export function* billingBatches(records: PluginIntelRecord[]) {
  for (let i = 0; i < records.length;) {
    const enriched = records[i].detailEnriched
    const start = i++
    while (i < records.length && records[i].detailEnriched === enriched) i++
    yield {
      rows: records.slice(start, i),
      eventName: enriched ? 'acquisition-enriched-detail' : 'plugin-record',
    }
  }
}
