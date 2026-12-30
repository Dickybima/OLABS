import { ChartNoAxesColumn, Flame, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CoinCard, CoinImage } from '../components/Bits'
import LogoObject from '../components/LogoObject'
import { getPairing } from '../config'
import { adapter } from '../lib/adapter'
import { ago, count, usd } from '../lib/format'
import { useLoad, useTitle } from '../lib/hooks'
import type { Coin } from '../lib/types'

const tabs = [
  { id: 'trending', label: 'Trending', icon: Flame, sort: (a: Coin, b: Coin) => b.volume24hUsd / b.marketCapUsd - a.volume24hUsd / a.marketCapUsd },
  { id: 'top', label: 'Top', icon: ChartNoAxesColumn, sort: (a: Coin, b: Coin) => b.marketCapUsd - a.marketCapUsd },
  { id: 'new', label: 'New', icon: Sparkles, sort: (a: Coin, b: Coin) => b.createdAt - a.createdAt },
]

const groups = ['All pairs', 'Crypto', 'Stocks'] as const

export default function Home() {
  useTitle()
  const [params, setParams] = useSearchParams()
  const tab = tabs.find((t) => t.id === params.get('sort')) ?? tabs[0]
  const coins = useLoad(() => adapter.listCoins(), 'coins')
  const stats = useLoad(() => adapter.stats(), 'stats')
  const newest = [...(coins.data ?? [])].sort(tabs[2].sort).slice(0, 3)
  const pairs = groups.find((g) => g === params.get('pairs')) ?? 'All pairs'
  const shown = coins.data?.filter((c) => pairs === 'All pairs' || getPairing(c.pairing).group === pairs).sort(tab.sort)
  const update = (key: string, value: string) => setParams((p) => { p.set(key, value); return p }, { replace: true, preventScrollReset: true })
  const s = stats.data
  return (
    <main className="wrap">
      <section className="hero">
        <div><h1>Launch your idea,<br />create a market.</h1><Link className="btn large" to="/create">Launch</Link></div>
        <LogoObject spin className="hero-logo" />
      </section>
      {(!coins.data || newest.length > 0) && <section className="latest" aria-labelledby="latest">
        <h2 id="latest">Just launched</h2>
        {newest.map((c) => (
          <Link key={c.address} to={`/coin/${c.address}`}>
            <CoinImage image={c.image} seed={c.address} name="" />
            <span className="clip"><b>{c.name}</b><br /><span className="muted">{ago(c.createdAt)} ago</span></span>
            <span className="end">{usd(c.marketCapUsd)}</span>
          </Link>
        ))}
      </section>}
      <dl className="stats">
        <div><dt>Volume</dt><dd>{s ? usd(s.volume) : '–'}</dd></div>
        <div><dt>Creator earnings</dt><dd>{s ? usd(s.earnings) : '–'}</dd></div>
        <div><dt>Tokens launched</dt><dd>{s ? count(s.launched) : '–'}</dd></div>
        <div><dt>Trades</dt><dd>{s ? count(s.trades) : '–'}</dd></div>
      </dl>
      <section aria-label="Coins">
        <div className="chips">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={`chip ${id}`} aria-pressed={tab.id === id} onClick={() => update('sort', id)}>
              <i><Icon size={14} aria-hidden="true" /></i>{label}
            </button>
          ))}
          <div className="ranges pair-filter">{groups.map((g) => <button type="button" key={g} aria-pressed={pairs === g} onClick={() => update('pairs', g)}>{g}</button>)}</div>
        </div>
        {coins.error && <div className="empty"><p>Unable to load coins.</p><button type="button" className="btn outline" onClick={coins.reload}>Try again</button></div>}
        {shown?.length === 0 && <div className="empty"><p className="muted">{coins.data?.length ? 'No coins with these pairs yet.' : 'No coins yet. Be the first.'}</p><Link className="btn" to="/create">Launch one</Link></div>}
        <div className="coins">
          {shown ? shown.map((c) => <CoinCard key={c.address} coin={c} />)
            : !coins.error && Array.from({ length: 6 }, (_, i) => <div key={i} className="coin-card skeleton" />)}
        </div>
      </section>
    </main>
  )
}
