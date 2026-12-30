import { t } from './i18n'
import { config, getPairing, pairings } from '../config'
import { intervals, toCandles } from './candles'
import type { Coin, Holder, LaunchInput, LaunchpadAdapter, Portfolio, Quote, Trade } from './types'

// Simulated data only. Nothing here touches a wallet or a chain.
const HOUR = 3_600_000
const DAY = 24 * HOUR
const SUPPLY = config.totalSupply
const START = Date.now()
const KEY = 'olabs.demo.v3'
const ME = '0x0000000000000000000000000000000000DE4000'

type Base = Omit<Coin, 'priceUsd' | 'marketCapUsd' | 'volume24hUsd' | 'change24h'> & {
  basePrice: number
  /** Virtual USD depth of the pool at the base price. */
  depth: number
  volume: number
  seed: number
}
interface Saved {
  connected: boolean
  coins: Base[]
  trades: (Trade & { multiplier: number })[]
  assets: Record<string, number>
  held: Record<string, number>
  claimable: number
}

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const hex = (r: () => number) => '0x' + Array.from({ length: 40 }, () => Math.floor(r() * 16).toString(16)).join('')

const names: [string, string, string][] = [
  ['Moss Radio', 'MOSS', 'A pirate station run by plants. Broadcasting damp frequencies since Tuesday.'],
  ['Paper Tiger', 'TIGER', 'Folded once, feared forever.'],
  ['Night Bakery', 'CRUMB', 'Fresh bread at 3am for people who are still awake.'],
  ['Black Coffee', 'BREW', 'Strong coffee, grounds included. No filter.'],
  ['Slow Boat', 'SLOWB', 'We will get there when we get there.'],
  ['Tiny Orchestra', 'TUTTI', 'Forty musicians in a matchbox.'],
  ['Garden Robot', 'WEEDR', 'An agent that waters things it was not asked to water.'],
  ['Left Sock', 'SOCK', 'The other half is still in the machine.'],
  ['Blue Hour', 'HOUR', 'The twenty minutes after sunset, on repeat.'],
  ['Arcade Ghost', 'BOO', 'Still holds the high score.'],
  ['Komodo Club', 'KMDO', 'Large lizards with small calendars.'],
  ['Static Garden', 'STATC', 'Generative flowers grown from TV noise.'],
  ['Second Lunch', 'LUNCH', 'Because the first one was a rehearsal.'],
  ['Postcard', 'WISH', 'Wish you were here. Signed, a stranger.'],
  ['Rubber Moon', 'BOUNC', 'Same moon, better physics.'],
  ['Office Plant', 'FERN', 'Most senior employee on the floor.'],
]

const seeded: Base[] = names.map(([name, symbol, description], i) => {
  const r = random(i * 977 + 11)
  const cap = Math.round(9_000 * Math.exp(r() * 5.4))
  const creator = hex(r)
  return {
    address: hex(r), name, symbol, description, creator,
    createdAt: START - (0.4 + r() ** 2 * 60) * DAY,
    pairing: pairings[r() < 0.6 ? 0 : Math.floor(r() * pairings.length)].symbol,
    holders: Math.round(20 + Math.sqrt(cap) * (0.8 + r())),
    creatorFeePercent: config.creatorFeePercent + [0, 0, 0, 1][Math.floor(r() * 4)],
    buybackVest: r() < 0.3,
    feeRecipient: creator,
    links: {}, basePrice: cap / SUPPLY, depth: cap * 0.2, volume: cap * (0.05 + r() * 0.8), seed: i + 1,
  }
})

const empty = (): Saved => ({
  connected: false, coins: [], trades: [], held: {}, claimable: 0,
  assets: Object.fromEntries(pairings.map((p) => [p.symbol, Number((10_000 / p.demoUsd).toPrecision(3))])),
})
function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...empty(), ...JSON.parse(raw) }
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return empty()
}
let state = load()
const listeners = new Set<() => void>()
function commit(next: Saved) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* keep the in-memory copy */ }
  listeners.forEach((fn) => fn())
}

const all = () => [...state.coins, ...seeded]
function find(address: string) {
  const coin = all().find((c) => c.address.toLowerCase() === address.toLowerCase())
  if (!coin) throw new Error('Coin not found')
  return coin
}

// A smooth, repeatable price path for sample coins; launched coins move only on trades.
function wave(seed: number, t: number) {
  if (!seed) return 0
  const r = random(seed * 31)
  let sum = 0
  for (const [period, size] of [[19 * DAY, 0.7], [5 * DAY, 0.4], [1.3 * DAY, 0.22], [7 * HOUR, 0.1], [1.7 * HOUR, 0.045], [0.4 * HOUR, 0.02], [0.09 * HOUR, 0.009]])
    sum += Math.sin((t / (period * (0.8 + r() * 0.4))) * 2 * Math.PI + r() * 6.28) * size
  return sum
}
const priceAt = (c: Base, t: number) =>
  c.basePrice * Math.exp(wave(c.seed, t) - wave(c.seed, START)) *
  state.trades.reduce((m, x) => (x.coin === c.address && x.time <= t ? m * x.multiplier : m), 1)

function view(c: Base): Coin {
  const now = Date.now()
  const price = priceAt(c, now)
  const traded = state.trades.filter((t) => t.coin === c.address && t.time > now - DAY).reduce((s, t) => s + t.usd, 0)
  const { basePrice: _b, depth: _d, volume, seed: _s, ...rest } = c
  return {
    ...rest, priceUsd: price, marketCapUsd: price * SUPPLY, volume24hUsd: volume + traded,
    change24h: c.createdAt > now - DAY ? null : (price / priceAt(c, now - DAY) - 1) * 100,
    holders: c.holders + (state.held[c.address] > 0 ? 1 : 0),
  }
}

function pool(c: Base) {
  const price = priceAt(c, Date.now())
  const usd = c.depth * Math.sqrt(price / c.basePrice)
  return { usd, tokens: usd / price }
}
const feeOf = (creatorFeePercent: number) => (creatorFeePercent + config.platformFeePercent) / 100

function price(c: Base, side: Trade['side'], amount: number): Quote & { multiplier: number; usd: number } {
  const p = pool(c)
  const fee = feeOf(c.creatorFeePercent)
  const rate = getPairing(c.pairing).demoUsd
  if (side === 'buy') {
    const usd = amount * rate
    const net = usd * (1 - fee)
    const multiplier = ((p.usd + net) / p.usd) ** 2
    return { out: (p.tokens * net) / (p.usd + net), feePaid: amount * fee, priceImpact: (multiplier - 1) * 100, multiplier, usd }
  }
  const usd = (p.usd * amount) / (p.tokens + amount)
  const multiplier = (p.tokens / (p.tokens + amount)) ** 2
  return { out: (usd * (1 - fee)) / rate, feePaid: (usd * fee) / rate, priceImpact: (1 - multiplier) * 100, multiplier, usd }
}

function sampleTrades(c: Base): Trade[] {
  if (!c.seed) return []
  const r = random(c.seed * 71)
  let t = START
  return Array.from({ length: 14 }, (_, i) => {
    t -= r() ** 2 * 40 * 60_000 + 20_000
    const usd = 5 + r() ** 3 * 900
    return { id: `${c.address}-${i}`, coin: c.address, side: r() < 0.58 ? 'buy' : 'sell', trader: hex(r), usd, tokens: usd / priceAt(c, t), time: t } as Trade
  })
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const requireAccount = () => { if (!state.connected) throw new Error(t('Connect a wallet first')) }
/** Fraction of supply an opening buy receives from an untouched pool. */
function openingShare(usd: number, extraFeePercent: number) {
  const net = usd * (1 - feeOf(config.creatorFeePercent + extraFeePercent))
  return net / (config.startingMarketCapUsd + net)
}
const newId = () => '0x' + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('')

export const demoAdapter: LaunchpadAdapter = {
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  account: () => (state.connected ? ME : null),
  async connect() { await wait(300); commit({ ...state, connected: true }); return ME },
  async disconnect() { commit({ ...state, connected: false }) },

  async stats() {
    const coins = all().map(view)
    const volume = coins.reduce((s, c) => s + c.volume24hUsd * Math.max(1, Math.min(30, (Date.now() - c.createdAt) / DAY)), 0)
    return { volume, earnings: (volume * config.creatorFeePercent) / 100, launched: coins.length, trades: Math.round(volume / 85) }
  },
  async listCoins() { return all().map(view) },
  async getCoin(address) { try { return view(find(address)) } catch { return null } },
  async recentTrades(coin) {
    const own = state.trades.filter((t) => !coin || t.coin === coin)
    const sample = coin ? sampleTrades(find(coin)) : seeded.flatMap((c) => sampleTrades(c).slice(0, 3))
    return [...own, ...sample].sort((a, b) => b.time - a.time).slice(0, 30)
  },
  async candles(address, interval) {
    const c = find(address)
    const now = Date.now()
    const step = intervals[interval] / 8
    const from = Math.max(c.createdAt, now - 150 * intervals[interval])
    const times = Array.from({ length: Math.floor((now - from) / step) + 1 }, (_, i) => from + i * step)
    const each = (view(c).volume24hUsd * step) / DAY
    return toCandles([...times, now].map((time) => ({ time, price: priceAt(c, time), volume: each * (0.3 + Math.abs(Math.sin(time / step * 1.7)) * 1.4) })), priceAt(c, from), interval)
  },
  async holders(address) {
    const c = find(address)
    const mine = ((state.held[c.address] ?? 0) / SUPPLY) * 100
    const list: Holder[] = []
    if (c.seed) {
      const r = random(c.seed * 13)
      let left = 58
      for (let i = 0; i < 8; i++) { const percent = left * (0.08 + r() * 0.12); left -= percent; list.push({ address: hex(r), percent }) }
    }
    if (mine > 0) list.push({ address: ME, label: 'You', percent: mine })
    const poolShare = c.seed ? 42 - Math.min(mine, 40) : 100 - mine
    list.push({ address: 'pool', label: 'Liquidity pool', percent: poolShare })
    return list.sort((a, b) => b.percent - a.percent)
  },
  async portfolio(): Promise<Portfolio> {
    return { assets: state.assets, coins: state.held, claimableUsd: state.claimable }
  },
  async openingBuyShare(pairing, amount, extra) { return amount > 0 ? openingShare(amount * getPairing(pairing).demoUsd, extra) * 100 : 0 },
  async quote(address, side, amount) { return price(find(address), side, amount) },

  async swap(address, side, amount) {
    requireAccount()
    await wait(600)
    const c = find(address)
    const paid = state.assets[c.pairing] ?? 0
    const held = state.held[c.address] ?? 0
    if (!(amount > 0) || !Number.isFinite(amount)) throw new Error(t('Enter an amount'))
    if (amount > (side === 'buy' ? paid : held)) throw new Error(t('Not enough {0}', side === 'buy' ? c.pairing : c.symbol))
    const q = price(c, side, amount)
    const trade = { id: newId(), coin: c.address, side, trader: ME, usd: q.usd, tokens: side === 'buy' ? q.out : amount, time: Date.now(), multiplier: q.multiplier }
    const earned = c.feeRecipient === ME && !c.buybackVest ? (q.usd * c.creatorFeePercent) / 100 : 0
    commit({
      ...state,
      trades: [trade, ...state.trades],
      assets: { ...state.assets, [c.pairing]: side === 'buy' ? paid - amount : paid + q.out },
      held: { ...state.held, [c.address]: side === 'buy' ? held + q.out : held - amount },
      claimable: state.claimable + earned,
    })
    return trade
  },

  async launch(input: LaunchInput) {
    requireAccount()
    await wait(900)
    const { openingBuy, extraFeePercent, ...rest } = input
    if (!(extraFeePercent >= 0 && extraFeePercent <= config.maxExtraFeePercent)) throw new Error(t('Extra fee is out of range'))
    if (!(openingBuy >= 0)) throw new Error(t('Enter a valid opening buy'))
    const usd = openingBuy * getPairing(input.pairing).demoUsd
    const share = openingShare(usd, extraFeePercent)
    if (share * 100 > config.maxOpeningBuyPercent) throw new Error(t('The opening buy can take at most {0}% of supply', config.maxOpeningBuyPercent))
    const assets = { ...state.assets }
    for (const [symbol, cost] of [[config.launchFee.symbol, config.launchFee.amount], [input.pairing, openingBuy]] as const) {
      const left = (assets[symbol] ?? 0) - cost
      if (left < 0) throw new Error(t('Not enough {0}', symbol))
      assets[symbol] = left
    }
    const now = Date.now()
    const coin: Base = {
      ...rest, creatorFeePercent: config.creatorFeePercent + extraFeePercent, address: newId(), creator: ME, createdAt: now, holders: 0,
      basePrice: config.startingMarketCapUsd / SUPPLY, depth: config.startingMarketCapUsd, volume: 0, seed: 0,
    }
    const tokens = SUPPLY * share
    commit({
      ...state,
      coins: [coin, ...state.coins],
      assets,
      held: tokens ? { ...state.held, [coin.address]: tokens } : state.held,
      trades: tokens
        ? [{ id: newId(), coin: coin.address, side: 'buy', trader: ME, usd, tokens, time: now, multiplier: 1 / (1 - share) ** 2 }, ...state.trades]
        : state.trades,
    })
    return coin.address
  },
  async claim() {
    requireAccount()
    await wait(500)
    const usd = state.claimable
    commit({ ...state, claimable: 0, assets: { ...state.assets, USDT0: (state.assets.USDT0 ?? 0) + usd } })
    return usd
  },
}
