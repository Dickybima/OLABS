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

/** `time` is when the candle starts; prices and volume are in USD. */
export interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number }
export type Interval = '1m' | '5m' | '15m' | '1h' | '4h' | '1D'
export interface Holder { address: string; label?: 'You' | 'Liquidity pool' | 'Fees and vesting'; percent: number }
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

/** Told what is happening while a transaction is in progress. */
export type Status = (text: string) => void
export interface Vesting {
  canBuyback: boolean
  /** Creator fees waiting for the next buyback. */
  potUsd: number
  /** The connected account's coins: still vesting, and ready to release. */
  locked: number
  ready: number
  ids: number[]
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
  /** Wallets found in this browser, when there is a choice to make. */
  wallets?(): { id: string; name: string; icon?: string }[]
  connect(wallet?: string): Promise<string>
  disconnect(): Promise<void>
  /** Email sign-in and more wallets, when the network's adapter offers them. */
  signIn?: { ready(): Promise<boolean>; open(how: 'wallet' | 'email'): void; exportKey(): (() => Promise<void>) | null }
  stats(): Promise<Stats>
  listCoins(): Promise<Coin[]>
  getCoin(address: string): Promise<Coin | null>
  recentTrades(coin?: string): Promise<Trade[]>
  /** Oldest first, and never empty. */
  candles(coin: string, interval: Interval): Promise<Candle[]>
  holders(coin: string): Promise<Holder[]>
  portfolio(): Promise<Portfolio>
  /** Share of supply (0-100) an opening buy would get. */
  openingBuyShare(pairing: string, amount: number, extraFeePercent: number): Promise<number>
  quote(coin: string, side: Trade['side'], amount: number): Promise<Quote>
  /** `expected` is the quote the person saw; the trade fails if it would do much worse. */
  swap(coin: string, side: Trade['side'], amount: number, expected: number, onStatus?: Status): Promise<Trade>
  launch(input: LaunchInput, onStatus?: Status): Promise<string>
  claim(onStatus?: Status): Promise<number>
  vesting?(coin: string): Promise<Vesting>
  buyback?(coin: string, onStatus?: Status): Promise<void>
  release?(coin: string, ids: number[], onStatus?: Status): Promise<void>
}
