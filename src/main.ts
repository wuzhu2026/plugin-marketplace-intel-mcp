import { runPluginIntel } from './runner.ts'
import { billingBatches } from './billing.ts'
import type { ActorInput } from './types.ts'

async function loadActor() {
  try {
    return (await import('apify')).Actor
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code !== 'ERR_MODULE_NOT_FOUND' ||
      !String(error).includes("Cannot find package 'apify'") ||
      process.env.APIFY_IS_AT_HOME
    )
      throw error
    return null
  }
}

const Actor = await loadActor()
if (!Actor) {
  console.warn('Apify SDK unavailable. Running locally without storage or billing.')
  console.log(JSON.stringify(await runPluginIntel(JSON.parse(process.env.ACTOR_INPUT || '{}'))))
} else {
  await Actor.init()
  try {
    const input = (await Actor.getInput<Partial<ActorInput>>()) ?? {}
    const { records, warnings, stats } = await runPluginIntel(input)
    for (const warning of warnings) console.warn(warning)
    // Keep global ranking intact when switching between event prices.
    let stored = 0
    for (const { rows, eventName } of billingBatches(records)) {
      const receipt = await Actor.pushData(
        rows.map((row) => ({ ...row })),
        eventName,
      )
      stored += receipt.eventChargeLimitReached ? receipt.chargedCount : rows.length
    }
    await Actor.exit({
      statusMessage: `Saved ${stored} of ${stats.returned} matches from ${stats.fetched} candidates. ${warnings.length} warning(s).`,
    })
  } catch (error) {
    console.error(error)
    await Actor.fail({ statusMessage: String(error).slice(0, 250) })
  }
}
