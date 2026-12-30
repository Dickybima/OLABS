// USD prices for the paired tokens. Runs on Vercel; vite.config.ts serves it in development.
const stocks = ['AAPLx', 'NVDAx', 'TSLAx', 'MSFTx', 'AMZNx', 'GOOGLx', 'METAx', 'SPYx', 'QQQx', 'COINx', 'MSTRx', 'CRCLx', 'HOODx']
const crypto = { OKB: ['OKB-USDT', 'okb'], xBTC: ['BTC-USDT', 'bitcoin'], xETH: ['ETH-USDT', 'ethereum'], xSOL: ['SOL-USDT', 'solana'] }

async function json(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`)
  return res.json()
}
async function fromOkx() {
  return Promise.all(Object.entries(crypto).map(async ([symbol, [id]]) => [symbol, (await json(`https://www.okx.com/api/v5/market/ticker?instId=${id}`)).data[0].last]))
}
async function fromCoinGecko() {
  const ids = Object.values(crypto).map((c) => c[1]).join()
  const data = await json(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`)
  return Object.entries(crypto).map(([symbol, [, id]]) => [symbol, data[id].usd])
}

export async function GET() {
  const [coins, ...shares] = await Promise.all([
    fromOkx().catch(fromCoinGecko).catch(() => []),
    ...stocks.map((s) => json(`https://api.xstocks.fi/api/v2/public/assets/${s}/price-data`).then((d) => [s, d.quote], () => [s, 0])),
  ])
  // A token whose price is unknown is left out: the site then refuses to launch against it.
  const prices = Object.fromEntries([...coins, ...shares].map(([s, p]) => [s, Number(p)]).filter(([, p]) => Number.isFinite(p) && p > 0))
  return Response.json({ USDT0: 1, USDC: 1, USDG: 1, ...prices }, { headers: { 'cache-control': 'public, max-age=15, s-maxage=30, stale-while-revalidate=120' } })
}
