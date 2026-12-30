export interface Coin {
  address: string
  name: string
  symbol: string
  description: string
  image?: string
  creator: string
  createdAt: number
  pairing: string
  priceUsd: number
  marketCapUsd: number
  volume24hUsd: number
  /** Null when the coin is younger than 24 hours. */
  change24h: number | null
  holders: number
  /** Creator's cut of each trade, including any extra fee. */
  creatorFeePercent: number
  /** Creator fees buy the coin back and vest it to the recipient, instead of paying out. */
  buybackVest: boolean
  feeRecipient: string
  links: { website?: string; x?: string; telegram?: string }
}

export interface Trade {
  id: string
  coin: string
  side: 'buy' | 'sell'
  trader: string
  usd: number
  tokens: number
  time: number
}

export interface PricePoint { time: number; price: number }
export type Range = '1H' | '24H' | '7D' | 'All'
export interface Holder { address: string; label?: string; percent: number }
export interface Stats { volume: number; earnings: number; launched: number; trades: number }
export interface Quote { out: number; feePaid: number; priceImpact: number }

export interface LaunchInput {
  name: string
  symbol: string
  description: string
  image?: string
  pairing: string
  feeRecipient: string
  /** Amount of the paired asset spent on the creator's first buy. */
  openingBuy: number
  extraFeePercent: number
  buybackVest: boolean
  links: Coin['links']
}

export interface Portfolio {
  /** Paired-asset balances, by symbol. */
  assets: Record<string, number>
  /** Coin balances, by coin address. */
  coins: Record<string, number>
  claimableUsd: number
}

/**
 * The only boundary between the interface and a blockchain.
 * Implement this for the chosen network and export it from adapter.ts.
 * (Convert to base units with BigInt inside the adapter, never in the UI.)
 */
export interface LaunchpadAdapter {
  subscribe(onChange: () => void): () => void
  account(): string | null
  connect(): Promise<string>
  disconnect(): Promise<void>
  stats(): Promise<Stats>
  listCoins(): Promise<Coin[]>
  getCoin(address: string): Promise<Coin | null>
  recentTrades(coin?: string): Promise<Trade[]>
  priceHistory(coin: string, range: Range): Promise<PricePoint[]>
  holders(coin: string): Promise<Holder[]>
  portfolio(): Promise<Portfolio>
  /** Share of supply (0-100) an opening buy would get. */
  openingBuyShare(pairing: string, amount: number, extraFeePercent: number): Promise<number>
  quote(coin: string, side: Trade['side'], amount: number): Promise<Quote>
  swap(coin: string, side: Trade['side'], amount: number): Promise<Trade>
  launch(input: LaunchInput): Promise<string>
  claim(): Promise<number>
}
