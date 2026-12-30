import { config } from '../config'
import { chainAdapter } from './chainAdapter'
import { demoAdapter } from './demoAdapter'
import type { LaunchpadAdapter } from './types'

/** Real once the contract addresses are set in config.ts, simulated until then. */
export const adapter: LaunchpadAdapter = config.demo ? demoAdapter : chainAdapter
