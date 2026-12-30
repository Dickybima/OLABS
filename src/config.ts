/** Everything you are likely to change when picking a network or rebranding. */
export type PairingGroup = 'Crypto' | 'Stocks'
export interface Pairing {
  symbol: string
  name: string
  group: PairingGroup
  color: string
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
  startingMarketCapUsd: 7_500,
  /** One-off cost of launching, paid in the network's own coin. */
  launchFee: { amount: 0.0005, symbol: 'ETH' },
  /** Trading fee = creator fee + platform fee + whatever extra the creator adds. */
  creatorFeePercent: 0.7,
  platformFeePercent: 0.3,
  maxExtraFeePercent: 5,
  /** Largest share of supply the creator can take with the opening buy. */
  maxOpeningBuyPercent: 10,
  vestingLabel: '1 year',
  maxImageMb: 5,
}

export const pairings: Pairing[] = [
  { symbol: 'ETH', name: 'Ether', group: 'Crypto', color: '#5a73dc', demoUsd: 3000 },
  { symbol: 'USDC', name: 'USD Coin', group: 'Crypto', color: '#2775ca', demoUsd: 1 },
  { symbol: 'BTC', name: 'Wrapped Bitcoin', group: 'Crypto', color: '#c96a00', demoUsd: 90000 },
  { symbol: 'SOL', name: 'Wrapped Solana', group: 'Crypto', color: '#7a4fe0', demoUsd: 150 },
  { symbol: 'AAPL', name: 'Apple Inc.', group: 'Stocks', color: '#62656c', demoUsd: 250 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', group: 'Stocks', color: '#5a8a00', demoUsd: 180 },
  { symbol: 'TSLA', name: 'Tesla Inc.', group: 'Stocks', color: '#cc2030', demoUsd: 400 },
]

export const getPairing = (symbol: string) => pairings.find((p) => p.symbol === symbol) ?? pairings[0]

/** Loose on purpose: tighten to the chosen chain's address format. */
export const isAddress = (value: string) => /^[A-Za-z0-9]{26,66}$/.test(value.trim())
