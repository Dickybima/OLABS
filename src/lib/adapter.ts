import type { LaunchpadAdapter } from './types'
import { demoAdapter } from './demoAdapter'

/** Swap this one line for a real network adapter. */
export const adapter: LaunchpadAdapter = demoAdapter
