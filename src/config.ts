/** Everything you are likely to change when picking a network or rebranding. */
export type PairingGroup = 'Crypto' | 'Stocks'
export interface Pairing {
  symbol: string
  name: string
  group: PairingGroup
  popular?: boolean
  /** Sample price used by the demo adapter only. */
  demoUsd: number
}

export const config = {
  brand: 'OLABS',
  /** Shown in the launch preview and coin details. Replace once the chain is chosen. */
  networkName: 'Not set yet',
  /** Turn off once a real adapter is connected in src/lib/adapter.ts. */
  demo: true,
  totalSupply: 1_000_000_000,
  startingMarketCapUsd: 5_000,
  swapFeePercent: 1,
  maxPrebuyPercent: 10,
  maxVestingPercent: 15,
  vestingLabel: '1 year',
  maxImageMb: 5,
}

export const pairings: Pairing[] = [
  { symbol: 'ETH', name: 'Ether', group: 'Crypto', popular: true, demoUsd: 3000 },
  { symbol: 'USDC', name: 'USD Coin', group: 'Crypto', popular: true, demoUsd: 1 },
  { symbol: 'BTC', name: 'Wrapped Bitcoin', group: 'Crypto', popular: true, demoUsd: 90000 },
  { symbol: 'SOL', name: 'Wrapped Solana', group: 'Crypto', demoUsd: 150 },
  { symbol: 'AAPL', name: 'Apple Inc.', group: 'Stocks', popular: true, demoUsd: 250 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', group: 'Stocks', demoUsd: 180 },
  { symbol: 'TSLA', name: 'Tesla Inc.', group: 'Stocks', demoUsd: 400 },
]

export const getPairing = (symbol: string) => pairings.find((p) => p.symbol === symbol) ?? pairings[0]

/** Loose on purpose: tighten to the chosen chain's address format. */
export const isAddress = (value: string) => /^[A-Za-z0-9]{26,66}$/.test(value.trim())
