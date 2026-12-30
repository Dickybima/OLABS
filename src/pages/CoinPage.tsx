import { t } from '../lib/i18n'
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
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast(t('Could not copy the address')) }
  }
  return <button type="button" className="copy" onClick={copy} aria-label={t('Copy address {0}', value)}>{short(value)}{done ? <Check size={14} /> : <Copy size={14} />}</button>
}

function TradeBox({ coin }: { coin: Coin }) {
  const account = useAccount()
  const toast = useToast()
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [text, setText] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [busy, setBusy] = useState('')
  const [quoteError, setQuoteError] = useState('')
  const { data: wallet } = useLoad(() => adapter.portfolio(), `portfolio:${account}`)
  const buying = side === 'buy'
  const unit = buying ? coin.pairing : coin.symbol
  const balance = account ? (buying ? wallet?.assets[coin.pairing] : wallet?.coins[coin.address]) ?? 0 : 0
  const value = Number(text)
  const valid = text !== '' && Number.isFinite(value) && value > 0
  useEffect(() => {
    let active = true
    setQuote(null)
    setQuoteError('')
    // Wait for typing to stop before asking the network.
    const timer = valid ? setTimeout(() => adapter.quote(coin.address, side, value).then((q) => active && setQuote(q), (e) => active && setQuoteError(messageOf(e))), config.demo ? 0 : 250) : 0
    return () => { active = false; clearTimeout(timer) }
  }, [coin.address, coin.priceUsd, side, valid, value])
  const tooMuch = account !== null && valid && value > balance
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quote || busy) return
    setBusy(t('Confirming…'))
    try {
      const done = await adapter.swap(coin.address, side, value, quote.out, setBusy)
      toast(t(buying ? 'Bought {0} {1}' : 'Sold {0} {1}', amount(done.tokens), coin.symbol))
      setText('')
    } catch (error) { toast(messageOf(error)) } finally { setBusy('') }
  }
  return (
    <form className="panel trade" onSubmit={submit}>
      <div className={`segment ${side}`}>
        {(['buy', 'sell'] as const).map((s) => <button type="button" key={s} aria-pressed={side === s} onClick={() => { setSide(s); setText('') }}>{t(s === 'buy' ? 'Buy' : 'Sell')}</button>)}
      </div>
      <div className="row"><label htmlFor="amount">{t('You pay')}</label>{account && <span className="muted">{t('Balance {0}', amount(balance))}</span>}</div>
      <div className="amount">
        <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0" value={text} aria-describedby="trade-help"
          onChange={(e) => { const v = e.target.value.replace(',', '.'); if (/^\d*\.?\d*$/.test(v)) setText(v) }} />
        <span className="inline">{buying ? <PairIcon symbol={coin.pairing} /> : <CoinImage image={coin.image} seed={coin.address} name="" />}{unit}</span>
      </div>
      {account && <div className="quick">{[10, 25, 50, 100].map((p) => <button type="button" key={p} disabled={!balance} onClick={() => setText(p === 100 ? String(balance) : String(Number((balance * p / 100).toPrecision(8))))}>{p === 100 ? t('Max') : `${p}%`}</button>)}</div>}
      <dl className="lines" id="trade-help">
        <div><dt>{t('You receive')}</dt><dd><b>{quote ? `${amount(quote.out)} ${buying ? coin.symbol : coin.pairing}` : '–'}</b></dd></div>
        <div><dt>{t('Price impact')}</dt><dd className={quote && quote.priceImpact > 10 ? 'down' : ''}>{quote ? `${quote.priceImpact.toFixed(2)}%` : '–'}</dd></div>
        {quote && !config.demo && <div><dt>{t('Least you get')}</dt><dd>{amount(quote.out * (1 - config.slippagePercent / 100))}</dd></div>}
        <div><dt>{t('Fee ({0})', rate(coin.creatorFeePercent + config.platformFeePercent))}</dt><dd>{quote ? `${amount(quote.feePaid)} ${coin.pairing}` : '–'}</dd></div>
      </dl>
      {quoteError && <p className="error">{quoteError}</p>}
      {account
        ? <button className="btn large full" disabled={!valid || tooMuch || !quote || Boolean(busy)}>{busy ? busy : tooMuch ? t('Not enough {0}', unit) : t(buying ? 'Buy {0}' : 'Sell {0}', coin.symbol)}</button>
        : <ConnectButton className="btn large full" />}
    </form>
  )
}

/** For the fee recipient of a buyback coin, and anyone with coins still vesting. */
function VestingBox({ coin }: { coin: Coin }) {
  const account = useAccount()
  const toast = useToast()
  const [busy, setBusy] = useState('')
  const { data: v } = useLoad(async () => adapter.vesting?.(coin.address), `${coin.address}:${account}`)
  if (!v || !(v.canBuyback || v.locked || v.ready)) return null
  const run = async (work: (say: (text: string) => void) => Promise<void>, done: string) => {
    setBusy(t('Confirming…'))
    try { await work(setBusy); toast(done) } catch (e) { toast(messageOf(e)) } finally { setBusy('') }
  }
  return (
    <section className="panel stack">
      <h2>{t('Buyback & vest')}</h2>
      <dl className="lines">
        {v.canBuyback && <div><dt>{t('Fees ready to buy back')}</dt><dd>{usd(v.potUsd)}</dd></div>}
        <div><dt>{t('Vesting')}</dt><dd>{amount(v.locked)} {coin.symbol}</dd></div>
        <div><dt>{t('Ready to release')}</dt><dd>{amount(v.ready)} {coin.symbol}</dd></div>
      </dl>
      {v.canBuyback && <button type="button" className="btn full" disabled={!v.potUsd || Boolean(busy)} onClick={() => run((say) => adapter.buyback!(coin.address, say), t('Bought back and vesting'))}>{busy || t('Buy back now')}</button>}
      {v.ready > 0 && <button type="button" className="btn outline full" disabled={Boolean(busy)} onClick={() => run((say) => adapter.release!(coin.address, v.ids, say), t('Coins released'))}>{t('Release coins')}</button>}
    </section>
  )
}

export default function CoinPage() {
  const { address = '' } = useParams()
  const [range, setRange] = useState<Range>('24H')
  const [tab, setTab] = useState<'activity' | 'holders'>('activity')
  const { data: coin, error, reload } = useLoad(() => adapter.getCoin(address), address)
  const id = coin?.address ?? ''
  const history = useLoad(async () => (id ? adapter.priceHistory(id, range) : []), `${id}:${range}`)
  const trades = useLoad(async () => (id ? adapter.recentTrades(id) : []), id)
  const holders = useLoad(async () => (id ? adapter.holders(id) : []), id)
  useTitle(coin ? `$${coin.symbol}` : t('Coin'))
  if (error) return <main className="wrap empty tall"><h1>{t('Unable to load this coin')}</h1><p className="muted">{error}</p><button type="button" className="btn" onClick={reload}>{t('Try again')}</button></main>
  if (coin === null) return <main className="wrap empty tall"><h1>{t('Coin not found')}</h1><p className="muted">{t('Check the address, or browse all coins.')}</p><Link className="btn" to="/">{t('Browse coins')}</Link></main>
  if (!coin) return <main className="wrap coin-layout"><div className="panel skeleton tall" /><div className="panel skeleton" /></main>
  const links = [[t('Website'), coin.links.website], ['X', coin.links.x], ['Telegram', coin.links.telegram]].filter((l): l is [string, string] => Boolean(l[1]))
  return (
    <main className="wrap coin-layout">
      <div className="stack">
        <section className="panel">
          <div className="coin-head">
            <CoinImage image={coin.image} seed={coin.address} name="" />
            <div className="coin-title"><h1 className="clip">{coin.name}</h1><span className="muted">${coin.symbol}</span> <CopyAddress value={coin.address} /></div>
            <div className="end"><strong className="big">{price(coin.priceUsd)}</strong><br /><Change value={coin.change24h} />{coin.change24h !== null && <span className="muted"> 24h</span>}</div>
          </div>
          <div className="ranges">{(['1H', '24H', '7D', 'All'] as Range[]).map((r) => <button type="button" key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r === 'All' ? t('All') : r}</button>)}</div>
          {history.data?.length ? <PriceChart points={history.data} /> : <div className="chart skeleton" />}
          <dl className="facts">
            <div><dt>{t('Market cap')}</dt><dd>{usd(coin.marketCapUsd)}</dd></div>
            <div><dt>{t('24h volume')}</dt><dd>{usd(coin.volume24hUsd)}</dd></div>
            <div><dt>{t('Holders')}</dt><dd>{count(coin.holders)}</dd></div>
            <div><dt>{t('Age')}</dt><dd>{ago(coin.createdAt)}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <div className="ranges tabs">
            <button type="button" aria-pressed={tab === 'activity'} onClick={() => setTab('activity')}>{t('Live activity')}</button>
            <button type="button" aria-pressed={tab === 'holders'} onClick={() => setTab('holders')}>{t('Holders')}</button>
          </div>
          {tab === 'activity' ? (
            trades.data?.length ? (
              <table><thead><tr><th>{t('Trader')}</th><th>{t('Type')}</th><th>{t('Value')}</th><th className="wide">{coin.symbol}</th><th>{t('Age')}</th></tr></thead>
                <tbody>{trades.data.map((x) => <tr key={x.id}><td>{short(x.trader)}</td><td className={x.side === 'buy' ? 'up' : 'down'}>{t(x.side === 'buy' ? 'Buy' : 'Sell')}</td><td>{usd(x.usd)}</td><td className="wide">{amount(x.tokens)}</td><td className="muted">{ago(x.time)}</td></tr>)}</tbody></table>
            ) : <p className="muted pad">{t('No trades yet. The first buy will show up here.')}</p>
          ) : (
            <table><thead><tr><th>{t('Holder')}</th><th>{t('Share of supply')}</th></tr></thead>
              <tbody>{holders.data?.map((h) => <tr key={h.address + h.label}><td>{h.label ? t(h.label) : short(h.address)}</td><td>{h.percent.toFixed(2)}%</td></tr>)}</tbody></table>
          )}
        </section>
      </div>
      <aside className="stack">
        <TradeBox key={coin.address} coin={coin} />
        <VestingBox coin={coin} />
        <section className="panel">
          <h2>{t('About')}</h2>
          {coin.description && <p className="about">{coin.description}</p>}
          {links.length > 0 && <div className="links">{links.map(([label, url]) => <a key={label} className="btn outline" href={url} target="_blank" rel="noopener noreferrer nofollow">{label}<ExternalLink size={14} /></a>)}</div>}
          <dl className="lines">
            <div><dt>{t('Creator')}</dt><dd>{short(coin.creator)}</dd></div>
            <div><dt>{t('Network')}</dt><dd>{config.network.name}</dd></div>
            <div><dt>{t('Paired with')}</dt><dd className="inline"><PairIcon symbol={coin.pairing} />{coin.pairing}</dd></div>
            <div><dt>{t('Creator fee')}</dt><dd>{rate(coin.creatorFeePercent)}</dd></div>
            <div><dt>{t('Fee recipient')}</dt><dd>{short(coin.feeRecipient)}</dd></div>
            <div><dt>{t('Buyback & vest')}</dt><dd>{t(coin.buybackVest ? 'On' : 'Off')}</dd></div>
          </dl>
        </section>
      </aside>
    </main>
  )
}
