import { t } from './i18n'
import { encodeAbiParameters, formatUnits, getAddress, hexToString, isAddressEqual, keccak256, maxUint256, parseEventLogs, parseUnits, stringToHex, toHex, zeroAddress, type Address, type Hex } from 'viem'
import { config, pairings, type Pairing } from '../config'
import { launchpadAbi, quoterAbi, routerAbi, stateAbi, tokenAbi } from './abi'
import { toCandles } from './candles'
import type { Coin, Holder, LaunchInput, LaunchpadAdapter, Quote, Trade } from './types'
import { connect, disconnect, explain, getAccount, onWalletChange, publicClient as client, signer, signIn, wallets } from './wallet'

const pad = config.contracts.launchpad as Address
const router = config.contracts.router as Address
const { poolManager, quoter, stateView } = config.uniswap as Record<string, Address>
const DAY = 86_400_000
const SPACING = 200
const MAX_TICK = 887_200
const SUPPLY = config.totalSupply
const PAGE = 200n
const MAX_COINS = 200n
const MAX_TRADES = 2_000
/** OKB kept back when spending the whole balance, to pay for this and later transactions. */
const GAS_RESERVE = parseUnits('0.001', 18)
const Q128 = 1n << 128n
const launchpad = { address: pad, abi: launchpadAbi } as const

const poolToken = (p: Pairing) => (p.poolAddress ?? p.address) as Address
const byPool = new Map(pairings.map((p) => [poolToken(p).toLowerCase(), p]))
const native = (p: Pairing) => poolToken(p) === zeroAddress
const num = (v: bigint, decimals = 18) => Number(formatUnits(v, decimals))
const units = (n: number, decimals: number) => parseUnits(n.toFixed(decimals), decimals)
/** Ten minutes from now by the network's clock, since the device's may be wrong. */
const deadline = async () => (await client.getBlock()).timestamp + 600n
const less = (v: bigint, percent: number) => (v * BigInt(Math.round((100 - percent) * 100))) / 10_000n
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

// ---------------------------------------------------------------- prices

/** USD per whole pool token. For stocks that is the wrapped token, which stands for a varying number of shares. */
interface Rates { usd: Record<string, number>; shares: Record<string, bigint> }
let rates: { at: number; value: Promise<Rates> } | undefined
function getRates() {
  if (!rates || Date.now() - rates.at > 60_000) {
    const value = (async () => {
      const stocks = pairings.filter((p) => p.poolAddress)
      const [quotes, perShare] = await Promise.all([
        fetch('/api/prices').then((r) => { if (!r.ok) throw new Error(t('Prices are unavailable')); return r.json() as Promise<Record<string, number>> }),
        client.multicall({ allowFailure: false, contracts: stocks.map((p) => ({ address: poolToken(p), abi: tokenAbi, functionName: 'convertToAssets', args: [10n ** 18n] }) as const) }),
      ])
      const shares = Object.fromEntries(stocks.map((p, i) => [p.symbol, perShare[i]]))
      return { shares, usd: Object.fromEntries(pairings.map((p) => [p.symbol, (quotes[p.symbol] ?? 0) * (p.poolAddress ? num(shares[p.symbol]) : 1)])) }
    })()
    const entry = { at: Date.now(), value }
    rates = entry
    value.catch(() => { if (rates === entry) rates = undefined })
  }
  return rates.value
}

/** Whole pool tokens per whole coin, from a tick of raw pair units per raw coin unit. */
const tickPrice = (tick: number, p: Pairing) => 1.0001 ** tick * 10 ** (18 - p.decimals)
const startTick = (p: Pairing, usd: number) => {
  if (!(usd > 0)) throw new Error(t('No price for {0} right now. Try again later or pick another pair.', p.symbol))
  return Math.round(Math.log((config.startingMarketCapUsd / SUPPLY / usd) * 10 ** (p.decimals - 18)) / Math.log(1.0001) / SPACING) * SPACING
}

// ---------------------------------------------------------------- coins and trades

interface Meta { d?: string; i?: string; w?: string; x?: string; t?: string }
const https = (v: unknown) => { try { return typeof v === 'string' && v.length <= 500 && new URL(v).protocol === 'https:' ? v : undefined } catch { return undefined } }
/** Anyone can write anything here, so only known-safe shapes get through. */
function readMeta(raw: Hex) {
  let m: Meta = {}
  try { m = JSON.parse(hexToString(raw)) ?? {} } catch { /* no usable details */ }
  const image = typeof m.i === 'string' && /^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(m.i) ? m.i : https(m.i)
  return { description: typeof m.d === 'string' ? m.d.slice(0, 500) : '', image, links: { website: https(m.w), x: https(m.x), telegram: https(m.t) } }
}

interface RawTrade { trader: Address; time: number; isBuy: boolean; tick: number; pairAmount: bigint; coinAmount: bigint }
interface Launch { coin: Address; pair: Address; creator: Address; feeRecipient: Address; fee: number; buybackVest: boolean; createdAt: number; startTick: number; volume: bigint }
interface Entry { launch: Launch; pairing: Pairing; usd: number; coin: Coin; trades: RawTrade[]; count: number }
const fixed = new Map<string, { name: string; symbol: string } & ReturnType<typeof readMeta>>()
/** Trades never change, so only new ones are fetched. Newest first. */
const history = new Map<string, { count: number; list: RawTrade[] }>()

async function loadTrades({ coin, pair }: Launch, count: number) {
  // The pool's tick is the price of its first token, which may be either one. Make it always the coin's.
  const sign = BigInt(coin) < BigInt(pair) ? 1 : -1
  const known = history.get(coin)
  const since = Date.now() - DAY
  const list: RawTrade[] = []
  const missing = count - (known?.count ?? 0)
  while (list.length < Math.min(missing, MAX_TRADES)) {
    // Count from the oldest end, so trades arriving meanwhile cannot shift the pages.
    const total = Number(await client.readContract({ ...launchpad, functionName: 'tradeCount', args: [coin] }))
    const page = await client.readContract({ ...launchpad, functionName: 'getTrades', args: [coin, BigInt(total - count + list.length), PAGE] })
    if (!page.length) break
    list.push(...page.map((t) => ({ ...t, tick: t.tick * sign, time: t.time * 1000 })))
    if (!known && list.length < missing && list[list.length - 1].time < since) break
  }
  const merged = [...list.slice(0, missing), ...(known?.list ?? [])].slice(0, MAX_TRADES)
  history.set(coin, { count, list: merged })
  return merged
}

/** The coin lists only need the last day; the chart reads as far back as the limit. */
async function loadOlder({ launch: { coin, pair }, trades, count }: Entry) {
  const sign = BigInt(coin) < BigInt(pair) ? 1 : -1
  const list = [...trades]
  while (list.length < Math.min(count, MAX_TRADES)) {
    const total = Number(await client.readContract({ ...launchpad, functionName: 'tradeCount', args: [coin] }))
    const page = await client.readContract({ ...launchpad, functionName: 'getTrades', args: [coin, BigInt(total - count + list.length), PAGE] })
    if (!page.length) break
    list.push(...page.map((t) => ({ ...t, tick: t.tick * sign, time: t.time * 1000 })))
  }
  if (list.length > trades.length && history.get(coin)?.count === count) history.set(coin, { count, list })
  return list
}

async function build(launches: readonly Launch[]): Promise<Entry[]> {
  const known = launches.filter((l) => byPool.has(l.pair.toLowerCase()))
  const fresh = known.filter((l) => !fixed.has(l.coin))
  const [{ usd }, details, live] = await Promise.all([
    getRates(),
    client.multicall({ allowFailure: false, batchSize: 512, contracts: fresh.flatMap((l) => [
      { address: l.coin, abi: tokenAbi, functionName: 'name' }, { address: l.coin, abi: tokenAbi, functionName: 'symbol' },
      { ...launchpad, functionName: 'getMetadata', args: [l.coin] },
    ] as const) }) as Promise<string[]>,
    client.multicall({ allowFailure: false, contracts: known.flatMap((l) => [
      { address: l.coin, abi: tokenAbi, functionName: 'holders' }, { ...launchpad, functionName: 'tradeCount', args: [l.coin] },
    ] as const) }) as Promise<bigint[]>,
  ])
  fresh.forEach((l, i) => fixed.set(l.coin, { name: details[i * 3], symbol: details[i * 3 + 1], ...readMeta(details[i * 3 + 2] as Hex) }))
  const since = Date.now() - DAY
  return Promise.all(known.map(async (l, i) => {
    const pairing = byPool.get(l.pair.toLowerCase())!
    const count = Number(live[i * 2 + 1])
    const trades = await loadTrades(l, count)
    const rate = usd[pairing.symbol]
    const today = trades.filter((t) => t.time > since)
    const now = trades[0]?.tick ?? l.startTick
    const before = trades[today.length]?.tick ?? l.startTick
    const price = tickPrice(now, pairing) * rate
    const createdAt = l.createdAt * 1000
    return {
      launch: l, pairing, usd: rate, trades, count,
      coin: {
        address: l.coin, ...fixed.get(l.coin)!, creator: l.creator, createdAt, pairing: pairing.symbol,
        priceUsd: price, marketCapUsd: price * SUPPLY,
        volume24hUsd: today.reduce((s, t) => s + num(t.pairAmount, pairing.decimals), 0) * rate,
        change24h: createdAt > since ? null : (1.0001 ** (now - before) - 1) * 100,
        holders: Number(live[i * 2]),
        creatorFeePercent: l.fee / 10_000 - config.platformFeePercent,
        buybackVest: l.buybackVest, feeRecipient: l.feeRecipient,
      },
    }
  }))
}

/** One shared read of the chain until something changes. */
let snapshot: Promise<Entry[]> | undefined
let loading = false
function entries() {
  if (!snapshot) {
    const mine = client.readContract({ ...launchpad, functionName: 'getLaunches', args: [0n, MAX_COINS] }).then(build)
    snapshot = mine
    loading = true
    mine.catch(() => { if (snapshot === mine) snapshot = undefined }).finally(() => { if (snapshot === mine || !snapshot) loading = false })
  }
  return snapshot
}
const hidden = new Set(config.hiddenCoins.map((a) => a.toLowerCase()))
const visible = async () => (await entries()).filter((e) => !hidden.has(e.coin.address.toLowerCase()))

async function entry(address: string): Promise<Entry> {
  const hit = (await entries()).find((e) => same(e.coin.address, address))
  if (hit) return hit
  // Older than the newest MAX_COINS.
  const launch = await client.readContract({ ...launchpad, functionName: 'getLaunch', args: [getAddress(address)] })
  const [built] = isAddressEqual(launch.coin, zeroAddress) ? [] : await build([launch])
  if (!built) throw new Error('Coin not found')
  return built
}

const listeners = new Set<() => void>()
let poll = 0
function changed() { snapshot = undefined; listeners.forEach((fn) => fn()) }
onWalletChange(() => listeners.forEach((fn) => fn()))
document.addEventListener('visibilitychange', () => { if (!document.hidden && listeners.size) changed() })

const toTrade = (e: Entry, t: RawTrade, i: number): Trade => ({
  id: `${e.coin.address}-${e.count - i}`, coin: e.coin.address, side: t.isBuy ? 'buy' : 'sell', trader: t.trader,
  usd: num(t.pairAmount, e.pairing.decimals) * e.usd, tokens: num(t.coinAmount), time: t.time,
})

// ---------------------------------------------------------------- pools

const coinFirst = (e: Entry) => BigInt(e.launch.coin) < BigInt(e.launch.pair)
function poolKey(e: Entry) {
  const [currency0, currency1] = coinFirst(e) ? [e.launch.coin, e.launch.pair] : [e.launch.pair, e.launch.coin]
  return { currency0, currency1, fee: e.launch.fee, tickSpacing: SPACING, hooks: pad }
}
const poolId = (e: Entry) => {
  const k = poolKey(e)
  return keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [k.currency0, k.currency1, k.fee, k.tickSpacing, k.hooks]))
}

/** Trading fees still inside the pool, before the platform's share. */
async function uncollected(list: Entry[]) {
  const range = (e: Entry) => (coinFirst(e) ? [e.launch.startTick, MAX_TICK] : [-MAX_TICK, -e.launch.startTick]) as [number, number]
  const data = await client.multicall({ allowFailure: false, contracts: list.flatMap((e) => [
    { address: stateView, abi: stateAbi, functionName: 'getFeeGrowthInside', args: [poolId(e), ...range(e)] },
    { address: stateView, abi: stateAbi, functionName: 'getPositionInfo', args: [poolId(e), pad, ...range(e), toHex(0, { size: 32 })] },
  ] as const) }) as (readonly bigint[])[]
  return list.map((e, i) => {
    const [now0, now1] = data[i * 2], [liquidity, last0, last1] = data[i * 2 + 1]
    const earned = (now: bigint, last: bigint) => (((now - last) & maxUint256) * liquidity) / Q128
    const [a, b] = [earned(now0, last0), earned(now1, last1)]
    return coinFirst(e) ? { coin: a, pair: b } : { coin: b, pair: a }
  })
}
const platformCut = (v: bigint, e: Entry) => (v * BigInt(Math.round(config.platformFeePercent * 10_000))) / BigInt(e.launch.fee)

/** What the connected account could claim now: from which coins, in which tokens, worth how much. */
async function claimable(me: Address) {
  const list = await entries()
  const treasury = await client.readContract({ ...launchpad, functionName: 'treasury' })
  const isTreasury = same(treasury, me)
  const earns = (e: Entry) => same(e.launch.feeRecipient, me) && !e.launch.buybackVest
  const mine = list.filter((e) => isTreasury || earns(e))
  const pending = await uncollected(mine)
  const { usd } = await getRates()
  const tokens = new Map<Address, { price: number; decimals: number; amount: bigint }>()
  for (const p of pairings) tokens.set(poolToken(p), { price: usd[p.symbol], decimals: p.decimals, amount: 0n })
  for (const e of list) tokens.set(e.launch.coin, { price: e.coin.priceUsd, decimals: 18, amount: 0n })
  const all = [...tokens]
  const owed = await client.multicall({ allowFailure: false, contracts: all.map(([t]) => ({ ...launchpad, functionName: 'owed', args: [me, t] }) as const) })
  all.forEach(([, t], i) => { t.amount = owed[i] })
  const coins: Address[] = []
  mine.forEach((e, i) => {
    const share = (v: bigint) => { const cut = platformCut(v, e); return (isTreasury ? cut : 0n) + (earns(e) ? v - cut : 0n) }
    const [coin, pair] = [share(pending[i].coin), share(pending[i].pair)]
    if (!coin && !pair) return
    coins.push(e.launch.coin)
    tokens.get(e.launch.coin)!.amount += coin
    tokens.get(poolToken(e.pairing))!.amount += pair
  })
  const due = all.filter(([, t]) => t.amount > 0n)
  return { coins, tokens: due.map(([a]) => a), usd: due.reduce((s, [, t]) => s + num(t.amount, t.decimals) * t.price, 0) }
}

// ---------------------------------------------------------------- transactions

type Say = (status: string) => void
const quiet: Say = () => {}
async function confirmed(hash: Hex, say: Say) {
  say(t('Waiting for {0}…', config.network.name))
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 })
  if (receipt.status !== 'success') throw new Error(t('The transaction failed. Nothing was traded.'))
  return receipt
}
async function allow(token: Address, spender: Address, amount: bigint, symbol: string, say: Say) {
  const wallet = await signer()
  const owner = wallet.account.address
  if (await client.readContract({ address: token, abi: tokenAbi, functionName: 'allowance', args: [owner, spender] }) >= amount) return
  say(t('Approve {0} in your wallet…', symbol))
  await confirmed(await wallet.writeContract({ address: token, abi: tokenAbi, functionName: 'approve', args: [spender, amount] }), say)
}
const balanceOf = (token: Address, who: Address) => (token === zeroAddress ? client.getBalance({ address: who }) : client.readContract({ address: token, abi: tokenAbi, functionName: 'balanceOf', args: [who] }))
/** Exact units for a typed amount. "Max" is rounded for display, so near the balance means all of it. */
async function spendable(n: number, decimals: number, token: Address, who: Address, symbol: string, extra = 0n) {
  if (!(n > 0) || !Number.isFinite(n)) throw new Error(t('Enter an amount'))
  const wanted = units(n, decimals)
  const balance = await balanceOf(token, who)
  const most = token === zeroAddress ? balance - extra - GAS_RESERVE : balance
  if (wanted <= most) return (most - wanted) * 1_000_000_000n < most ? most : wanted
  if (most > 0n && n <= num(balance, decimals) * (1 + 1e-9) && (token === zeroAddress ? n >= num(balance, decimals) * 0.999999 : true)) return most
  throw new Error(token === zeroAddress ? t('Not enough OKB for the amount plus network fees') : t('Not enough {0}', symbol))
}
const attempt = <A extends unknown[], T>(fn: (...args: A) => Promise<T>) => async (...args: A): Promise<T> => {
  try { return await fn(...args) } catch (e) { throw explain(e) }
}
const toShares = (p: Pairing, v: bigint) => (p.poolAddress ? client.readContract({ address: poolToken(p), abi: tokenAbi, functionName: 'convertToShares', args: [v] }) : v)
const toAssets = (p: Pairing, v: bigint) => (p.poolAddress ? client.readContract({ address: poolToken(p), abi: tokenAbi, functionName: 'convertToAssets', args: [v] }) : v)

async function poolQuote(e: Entry, buy: boolean, amountIn: bigint) {
  if (!amountIn) return 0n
  const { result } = await client.simulateContract({ address: quoter, abi: quoterAbi, functionName: 'quoteExactInputSingle', args: [{ poolKey: poolKey(e), zeroForOne: buy !== coinFirst(e), exactAmount: amountIn, hookData: '0x' }] })
  return result[0]
}
function openingCoins(p: Pairing, usd: number, amount: number, extraFeePercent: number) {
  const net = amount * (1 - (config.creatorFeePercent + config.platformFeePercent + extraFeePercent) / 100)
  const cap = tickPrice(startTick(p, usd), p) * SUPPLY
  return (SUPPLY * net) / (cap + net)
}
const pairingOf = (symbol: string) => pairings.find((p) => p.symbol === symbol)!
/** The typed amount of a stock, in wrapped tokens. */
const inPool = (p: Pairing, amount: number, shares: Record<string, bigint>) => (p.poolAddress ? amount / num(shares[p.symbol]) : amount)

export const chainAdapter: LaunchpadAdapter = {
  subscribe(fn) {
    listeners.add(fn)
    if (!poll) poll = window.setInterval(() => { if (!document.hidden && !loading) changed() }, 15_000)
    return () => { listeners.delete(fn); if (!listeners.size) { clearInterval(poll); poll = 0 } }
  },
  account: getAccount,
  wallets,
  connect: attempt(connect),
  disconnect,
  signIn,

  async stats() {
    const list = await visible()
    const volume = (e: Entry) => num(e.launch.volume, e.pairing.decimals) * e.usd
    return {
      volume: list.reduce((s, e) => s + volume(e), 0),
      earnings: list.reduce((s, e) => s + (volume(e) * e.coin.creatorFeePercent) / 100, 0),
      launched: Number(await client.readContract({ ...launchpad, functionName: 'coinCount' })) - hidden.size,
      trades: list.reduce((s, e) => s + e.count, 0),
    }
  },
  listCoins: attempt(async () => (await visible()).map((e) => e.coin)),
  async getCoin(address) {
    try { return (await entry(address)).coin } catch (e) {
      // Only a coin that does not exist is "not found"; a network problem is an error.
      if (/not found|invalid/i.test((e as Error).message)) return null
      throw explain(e)
    }
  },
  async recentTrades(coin) {
    const list = coin ? [await entry(coin)] : await visible()
    return list.flatMap((e) => e.trades.slice(0, 30).map((t, i) => toTrade(e, t, i))).sort((a, b) => b.time - a.time).slice(0, 30)
  },
  async candles(address, interval) {
    const e = await entry(address)
    const trades = await loadOlder(e)
    const complete = trades.length >= e.count
    const usd = (tick: number) => tickPrice(tick, e.pairing) * e.usd
    // The opening price is known only when the history reaches back to the launch.
    const open = usd(complete ? e.launch.startTick : trades[trades.length - 1].tick)
    if (!trades.length) return toCandles([{ time: e.coin.createdAt, price: open, volume: 0 }], open, interval)
    return toCandles(trades.map((t) => ({ time: t.time, price: usd(t.tick), volume: num(t.pairAmount, e.pairing.decimals) * e.usd })).reverse(), open, interval)
  },
  async holders(address) {
    const e = await entry(address)
    const [vests] = await client.readContract({ ...launchpad, functionName: 'getVests', args: [e.launch.coin] })
    const me = getAccount()
    const people = [...new Set([...e.trades.map((t) => t.trader), e.launch.creator, e.launch.feeRecipient, ...vests.map((v) => v.beneficiary), ...(me ? [me] : [])].map((a) => getAddress(a)))]
    const who = [getAddress(poolManager), getAddress(pad), ...people]
    const balances = await client.multicall({ allowFailure: false, contracts: who.map((a) => ({ address: e.launch.coin, abi: tokenAbi, functionName: 'balanceOf', args: [a] }) as const) })
    return who.map((a, i): Holder => ({ address: a, percent: (num(balances[i]) / SUPPLY) * 100, label: i === 0 ? 'Liquidity pool' : i === 1 ? 'Fees and vesting' : me && same(a, me) ? 'You' : undefined }))
      .filter((h) => h.percent > 0).sort((a, b) => b.percent - a.percent).slice(0, 20)
  },
  async portfolio() {
    const me = getAccount()
    if (!me) return { assets: {}, coins: {}, claimableUsd: 0 }
    const list = await entries()
    const tokens = pairings.filter((p) => !native(p))
    const [okb, balances, due] = await Promise.all([
      client.getBalance({ address: me }),
      client.multicall({ allowFailure: false, contracts: [...tokens.map((p) => p.address as Address), ...list.map((e) => e.launch.coin)].map((address) => ({ address, abi: tokenAbi, functionName: 'balanceOf', args: [me] }) as const) }),
      claimable(me),
    ])
    const held = Object.fromEntries(tokens.map((p, i) => [p.symbol, num(balances[i], p.decimals)]))
    return {
      assets: Object.fromEntries(pairings.map((p) => [p.symbol, native(p) ? num(okb) : held[p.symbol]])),
      coins: Object.fromEntries(list.map((e, i) => [e.coin.address, num(balances[tokens.length + i])])),
      claimableUsd: due.usd,
    }
  },

  openingBuyShare: attempt(async (symbol, amount, extra) => {
    if (!(amount > 0)) return 0
    const { usd, shares } = await getRates()
    const p = pairingOf(symbol)
    return (openingCoins(p, usd[symbol], inPool(p, amount, shares), extra) / SUPPLY) * 100
  }),
  quote: attempt(async (address, side, amount): Promise<Quote> => {
    const e = await entry(address)
    const { pairing: p } = e
    const buy = side === 'buy'
    const fee = e.launch.fee / 1e6
    const spot = tickPrice(e.trades[0]?.tick ?? e.launch.startTick, p)
    const amountIn = buy ? await toShares(p, units(amount, p.decimals)) : units(amount, 18)
    const raw = await poolQuote(e, buy, amountIn)
    const [paid, got] = buy ? [num(amountIn, p.decimals), num(raw)] : [num(amountIn), num(raw, p.decimals)]
    const ideal = (buy ? paid / spot : paid * spot) * (1 - fee)
    const out = buy ? got : num(await toAssets(p, raw), p.decimals)
    return { out, feePaid: buy ? amount * fee : (out / (1 - fee)) * fee, priceImpact: Math.max(0, (1 - got / ideal) * 100) }
  }),
  swap: attempt(async (address, side, amount, expected, say = quiet) => {
    const wallet = await signer()
    const me = wallet.account.address
    const e = await entry(address)
    const { pairing: p } = e
    const buy = side === 'buy'
    const token = (buy ? p.address : e.launch.coin) as Address
    const value = await spendable(amount, buy ? p.decimals : 18, token, me, buy ? p.symbol : e.coin.symbol)
    if (token !== zeroAddress) await allow(token, router, value, buy ? p.symbol : e.coin.symbol, say)
    const minOut = less(units(expected, buy ? 18 : p.decimals), config.slippagePercent)
    const { request } = await client.simulateContract({
      account: me, address: router, abi: routerAbi, functionName: side, args: [e.launch.coin, value, minOut, await deadline()],
      ...(token === zeroAddress ? { value } : {}),
    } as Parameters<typeof client.simulateContract>[0])
    say(t('Confirm in your wallet…'))
    const receipt = await confirmed(await wallet.writeContract(request as Parameters<typeof wallet.writeContract>[0]), say)
    changed()
    // The trade as it was recorded, not as it was quoted.
    const done = (await entry(address)).trades.find((t) => same(t.trader, me))
    return { id: receipt.transactionHash, coin: e.coin.address, side, trader: me, usd: done ? num(done.pairAmount, p.decimals) * e.usd : 0, tokens: done ? num(done.coinAmount) : buy ? expected : amount, time: Date.now() }
  }),
  launch: attempt(async (input: LaunchInput, say = quiet) => {
    const wallet = await signer()
    const me = wallet.account.address
    const p = pairingOf(input.pairing)
    rates = undefined
    const [{ usd, shares }, fee] = await Promise.all([getRates(), client.readContract({ ...launchpad, functionName: 'launchFee' })])
    const tick = startTick(p, usd[p.symbol])
    let openingBuy = 0n
    let coins = 0
    if (input.openingBuy > 0) {
      openingBuy = await spendable(input.openingBuy, p.decimals, p.address as Address, me, p.symbol, fee)
      coins = openingCoins(p, usd[p.symbol], inPool(p, num(openingBuy, p.decimals), shares), input.extraFeePercent)
      if ((coins / SUPPLY) * 100 > config.maxOpeningBuyPercent) throw new Error(t('The opening buy can take at most {0}% of supply', config.maxOpeningBuyPercent))
      if (!native(p)) await allow(p.address as Address, pad, openingBuy, p.symbol, say)
    }
    const meta: Meta = { d: input.description || undefined, i: input.image, w: input.links.website, x: input.links.x, t: input.links.telegram }
    const metadata = stringToHex(JSON.stringify(meta))
    if (metadata.length / 2 > 20_000) throw new Error(t('The image and text are too large to store. Use a simpler image.'))
    const { request } = await client.simulateContract({
      ...launchpad, account: me, functionName: 'launch', value: fee + (native(p) ? openingBuy : 0n),
      args: [{
        name: input.name, symbol: input.symbol, metadata, pair: poolToken(p), startTick: tick, extraFee: Math.round(input.extraFeePercent * 10_000),
        feeRecipient: getAddress(input.feeRecipient), buybackVest: input.buybackVest, openingBuy, minCoinsOut: less(units(coins, 18), 1),
        salt: toHex(crypto.getRandomValues(new Uint8Array(32))), deadline: await deadline(),
      }],
    })
    say(t('Confirm in your wallet…'))
    const receipt = await confirmed(await wallet.writeContract(request), say)
    const [event] = parseEventLogs({ abi: launchpadAbi, eventName: 'Launched', logs: receipt.logs })
    changed()
    return event.args.coin
  }),
  claim: attempt(async (say = quiet) => {
    const wallet = await signer()
    const due = await claimable(wallet.account.address)
    if (!due.tokens.length) throw new Error(t('Nothing to claim yet'))
    const { request } = await client.simulateContract({ ...launchpad, account: wallet.account, functionName: 'claim', args: [due.coins, due.tokens, true] })
    say(t('Confirm in your wallet…'))
    await confirmed(await wallet.writeContract(request), say)
    changed()
    return due.usd
  }),

  vesting: attempt(async (address) => {
    const me = getAccount()
    const e = await entry(address)
    const at = { ...launchpad, args: [e.launch.coin] } as const
    const [[pending], pot, coinPot, [vests, ready]] = await Promise.all([
      uncollected([e]), client.readContract({ ...at, functionName: 'buybackPot' }), client.readContract({ ...at, functionName: 'coinPot' }), client.readContract({ ...at, functionName: 'getVests' }),
    ])
    const mine = vests.map((v, id) => ({ ...v, id, ready: ready[id] })).filter((v) => me && same(v.beneficiary, me))
    const creator = (v: bigint) => v - platformCut(v, e)
    const active = e.launch.buybackVest
    return {
      canBuyback: active && Boolean(me && same(e.launch.feeRecipient, me)),
      potUsd: active ? num(pot + creator(pending.pair), e.pairing.decimals) * e.usd + num(coinPot + creator(pending.coin)) * e.coin.priceUsd : 0,
      locked: num(mine.reduce((s, v) => s + v.amount - v.released - v.ready, 0n)),
      ready: num(mine.reduce((s, v) => s + v.ready, 0n)),
      ids: mine.filter((v) => v.ready > 0n).map((v) => v.id),
    }
  }),
  buyback: attempt(async (address, say = quiet) => {
    const wallet = await signer()
    const e = await entry(address)
    const at = { ...launchpad, args: [e.launch.coin] } as const
    const [[pending], pot] = await Promise.all([uncollected([e]), client.readContract({ ...at, functionName: 'buybackPot' })])
    const expected = await poolQuote(e, true, pot + pending.pair - platformCut(pending.pair, e))
    const { request } = await client.simulateContract({ ...launchpad, account: wallet.account, functionName: 'buyback', args: [e.launch.coin, less(expected, config.slippagePercent)] })
    say(t('Confirm in your wallet…'))
    await confirmed(await wallet.writeContract(request), say)
    changed()
  }),
  release: attempt(async (address, ids, say = quiet) => {
    const wallet = await signer()
    const { request } = await client.simulateContract({ ...launchpad, account: wallet.account, functionName: 'release', args: [getAddress(address), ids.map(BigInt)] })
    say(t('Confirm in your wallet…'))
    await confirmed(await wallet.writeContract(request), say)
    changed()
  }),
}
