import { ChartNoAxesColumn, Flame, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Change, CoinCard, CoinImage } from '../components/Bits'
import { adapter } from '../lib/adapter'
import { count, usd } from '../lib/format'
import { useLoad, useTitle } from '../lib/hooks'
import type { Coin } from '../lib/types'

const tabs = [
  { id: 'trending', label: 'Trending', icon: Flame, sort: (a: Coin, b: Coin) => b.volume24hUsd / b.marketCapUsd - a.volume24hUsd / a.marketCapUsd },
  { id: 'top', label: 'Top', icon: ChartNoAxesColumn, sort: (a: Coin, b: Coin) => b.marketCapUsd - a.marketCapUsd },
  { id: 'new', label: 'New', icon: Sparkles, sort: (a: Coin, b: Coin) => b.createdAt - a.createdAt },
]

export default function Home() {
  useTitle()
  const [params, setParams] = useSearchParams()
  const tab = tabs.find((t) => t.id === params.get('sort')) ?? tabs[0]
  const coins = useLoad(() => adapter.listCoins(), 'coins')
  const stats = useLoad(() => adapter.stats(), 'stats')
  const trending = [...(coins.data ?? [])].sort(tabs[0].sort).slice(0, 3)
  const s = stats.data
  return (
    <main className="wrap">
      <section className="hero">
        <div><h1>Launch your idea,<br />create a market.</h1><Link className="btn large" to="/create">Launch</Link></div>
        <div className="hero-list">
          <h2>Trending</h2>
          {trending.map((c) => (
            <Link key={c.address} to={`/coin/${c.address}`}>
              <CoinImage image={c.image} seed={c.address} name="" />
              <span className="clip"><b>{c.name}</b><br /><span className="muted">${c.symbol}</span></span>
              <span className="end">{usd(c.marketCapUsd)}<br /><Change value={c.change24h} /></span>
            </Link>
          ))}
        </div>
      </section>
      <dl className="stats">
        <div><dt>Volume</dt><dd>{s ? usd(s.volume) : '–'}</dd></div>
        <div><dt>Creator earnings</dt><dd>{s ? usd(s.earnings) : '–'}</dd></div>
        <div><dt>Tokens launched</dt><dd>{s ? count(s.launched) : '–'}</dd></div>
        <div><dt>Trades</dt><dd>{s ? count(s.trades) : '–'}</dd></div>
      </dl>
      <section aria-label="Coins">
        <div className="chips">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={`chip ${id}`} aria-pressed={tab.id === id} onClick={() => setParams({ sort: id }, { replace: true, preventScrollReset: true })}>
              <i><Icon size={14} aria-hidden="true" /></i>{label}
            </button>
          ))}
        </div>
        {coins.error && <div className="empty"><p>Unable to load coins.</p><button type="button" className="btn outline" onClick={coins.reload}>Try again</button></div>}
        <div className="coins">
          {coins.data ? [...coins.data].sort(tab.sort).map((c) => <CoinCard key={c.address} coin={c} />)
            : !coins.error && Array.from({ length: 6 }, (_, i) => <div key={i} className="coin-card skeleton" />)}
        </div>
      </section>
    </main>
  )
}
