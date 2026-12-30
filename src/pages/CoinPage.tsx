import { Check, Copy, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Change, CoinImage, ConnectButton, PairIcon } from '../components/Bits'
import PriceChart from '../components/PriceChart'
import { messageOf, useToast } from '../components/Toast'
import { config } from '../config'
import { adapter } from '../lib/adapter'
import { ago, amount, count, price, rate, short, usd } from '../lib/format'
import { useAccount, useLoad, useTitle } from '../lib/hooks'
import type { Coin, Quote, Range } from '../lib/types'

function CopyAddress({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  const toast = useToast()
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast('Could not copy the address') }
  }
  return <button type="button" className="copy" onClick={copy} aria-label={`Copy address ${value}`}>{short(value)}{done ? <Check size={14} /> : <Copy size={14} />}</button>
}

function TradeBox({ coin }: { coin: Coin }) {
  const account = useAccount()
  const toast = useToast()
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [text, setText] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [busy, setBusy] = useState(false)
  const { data: wallet } = useLoad(() => adapter.portfolio(), 'portfolio')
  const buying = side === 'buy'
  const unit = buying ? coin.pairing : coin.symbol
  const balance = account ? (buying ? wallet?.assets[coin.pairing] : wallet?.coins[coin.address]) ?? 0 : 0
  const value = Number(text)
  const valid = text !== '' && Number.isFinite(value) && value > 0
  useEffect(() => {
    let active = true
    setQuote(null)
    if (valid) adapter.quote(coin.address, side, value).then((q) => active && setQuote(q), () => {})
    return () => { active = false }
  }, [coin.address, coin.priceUsd, side, valid, value])
  const tooMuch = account !== null && valid && value > balance
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const t = await adapter.swap(coin.address, side, value)
      toast(`${buying ? 'Bought' : 'Sold'} ${amount(t.tokens)} ${coin.symbol}`)
      setText('')
    } catch (error) { toast(messageOf(error)) } finally { setBusy(false) }
  }
  return (
    <form className="panel trade" onSubmit={submit}>
      <div className={`segment ${side}`}>
        {(['buy', 'sell'] as const).map((s) => <button type="button" key={s} aria-pressed={side === s} onClick={() => { setSide(s); setText('') }}>{s === 'buy' ? 'Buy' : 'Sell'}</button>)}
      </div>
      <div className="row"><label htmlFor="amount">You pay</label>{account && <span className="muted">Balance {amount(balance)}</span>}</div>
      <div className="amount">
        <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0" value={text} aria-describedby="trade-help"
          onChange={(e) => { const v = e.target.value.replace(',', '.'); if (/^\d*\.?\d*$/.test(v)) setText(v) }} />
        <span className="inline">{buying ? <PairIcon symbol={coin.pairing} /> : <CoinImage image={coin.image} seed={coin.address} name="" />}{unit}</span>
      </div>
      {account && <div className="quick">{[10, 25, 50, 100].map((p) => <button type="button" key={p} disabled={!balance} onClick={() => setText(p === 100 ? String(balance) : String(Number((balance * p / 100).toPrecision(8))))}>{p === 100 ? 'Max' : `${p}%`}</button>)}</div>}
      <dl className="lines" id="trade-help">
        <div><dt>You receive</dt><dd><b>{quote ? `${amount(quote.out)} ${buying ? coin.symbol : coin.pairing}` : '–'}</b></dd></div>
        <div><dt>Price impact</dt><dd className={quote && quote.priceImpact > 10 ? 'down' : ''}>{quote ? `${quote.priceImpact.toFixed(2)}%` : '–'}</dd></div>
        <div><dt>Fee ({rate(coin.creatorFeePercent + config.platformFeePercent)})</dt><dd>{quote ? `${amount(quote.feePaid)} ${coin.pairing}` : '–'}</dd></div>
      </dl>
      {account
        ? <button className="btn large full" disabled={!valid || tooMuch || busy}>{busy ? 'Confirming…' : tooMuch ? `Not enough ${unit}` : `${buying ? 'Buy' : 'Sell'} ${coin.symbol}`}</button>
        : <ConnectButton className="btn large full" />}
    </form>
  )
}

export default function CoinPage() {
  const { address = '' } = useParams()
  const [range, setRange] = useState<Range>('24H')
  const [tab, setTab] = useState<'activity' | 'holders'>('activity')
  const { data: coin, error } = useLoad(() => adapter.getCoin(address), address)
  const id = coin?.address ?? ''
  const history = useLoad(async () => (id ? adapter.priceHistory(id, range) : []), `${id}:${range}`)
  const trades = useLoad(async () => (id ? adapter.recentTrades(id) : []), id)
  const holders = useLoad(async () => (id ? adapter.holders(id) : []), id)
  useTitle(coin ? `$${coin.symbol}` : 'Coin')
  if (coin === null || error) return <main className="wrap empty tall"><h1>Coin not found</h1><p className="muted">Check the address, or browse all coins.</p><Link className="btn" to="/">Browse coins</Link></main>
  if (!coin) return <main className="wrap coin-layout"><div className="panel skeleton tall" /><div className="panel skeleton" /></main>
  const links = [['Website', coin.links.website], ['X', coin.links.x], ['Telegram', coin.links.telegram]].filter((l): l is [string, string] => Boolean(l[1]))
  return (
    <main className="wrap coin-layout">
      <div className="stack">
        <section className="panel">
          <div className="coin-head">
            <CoinImage image={coin.image} seed={coin.address} name="" />
            <div className="coin-title"><h1 className="clip">{coin.name}</h1><span className="muted">${coin.symbol}</span> <CopyAddress value={coin.address} /></div>
            <div className="end"><strong className="big">{price(coin.priceUsd)}</strong><br /><Change value={coin.change24h} />{coin.change24h !== null && <span className="muted"> 24h</span>}</div>
          </div>
          <div className="ranges">{(['1H', '24H', '7D', 'All'] as Range[]).map((r) => <button type="button" key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>)}</div>
          {history.data?.length ? <PriceChart points={history.data} /> : <div className="chart skeleton" />}
          <dl className="facts">
            <div><dt>Market cap</dt><dd>{usd(coin.marketCapUsd)}</dd></div>
            <div><dt>24h volume</dt><dd>{usd(coin.volume24hUsd)}</dd></div>
            <div><dt>Holders</dt><dd>{count(coin.holders)}</dd></div>
            <div><dt>Age</dt><dd>{ago(coin.createdAt)}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <div className="ranges tabs">
            <button type="button" aria-pressed={tab === 'activity'} onClick={() => setTab('activity')}>Live activity</button>
            <button type="button" aria-pressed={tab === 'holders'} onClick={() => setTab('holders')}>Holders</button>
          </div>
          {tab === 'activity' ? (
            trades.data?.length ? (
              <table><thead><tr><th>Trader</th><th>Type</th><th>Value</th><th className="wide">{coin.symbol}</th><th>Age</th></tr></thead>
                <tbody>{trades.data.map((t) => <tr key={t.id}><td>{short(t.trader)}</td><td className={t.side === 'buy' ? 'up' : 'down'}>{t.side === 'buy' ? 'Buy' : 'Sell'}</td><td>{usd(t.usd)}</td><td className="wide">{amount(t.tokens)}</td><td className="muted">{ago(t.time)}</td></tr>)}</tbody></table>
            ) : <p className="muted pad">No trades yet. The first buy will show up here.</p>
          ) : (
            <table><thead><tr><th>Holder</th><th>Share of supply</th></tr></thead>
              <tbody>{holders.data?.map((h) => <tr key={h.address + h.label}><td>{h.label ?? short(h.address)}</td><td>{h.percent.toFixed(2)}%</td></tr>)}</tbody></table>
          )}
        </section>
      </div>
      <aside className="stack">
        <TradeBox key={coin.address} coin={coin} />
        <section className="panel">
          <h2>About</h2>
          {coin.description && <p className="about">{coin.description}</p>}
          {links.length > 0 && <div className="links">{links.map(([label, url]) => <a key={label} className="btn outline" href={url} target="_blank" rel="noopener noreferrer nofollow">{label}<ExternalLink size={14} /></a>)}</div>}
          <dl className="lines">
            <div><dt>Creator</dt><dd>{short(coin.creator)}</dd></div>
            <div><dt>Network</dt><dd>{config.network.name}</dd></div>
            <div><dt>Paired with</dt><dd className="inline"><PairIcon symbol={coin.pairing} />{coin.pairing}</dd></div>
            <div><dt>Creator fee</dt><dd>{rate(coin.creatorFeePercent)}</dd></div>
            <div><dt>Fee recipient</dt><dd>{short(coin.feeRecipient)}</dd></div>
            <div><dt>Buyback &amp; vest</dt><dd>{coin.buybackVest ? 'On' : 'Off'}</dd></div>
          </dl>
        </section>
      </aside>
    </main>
  )
}
