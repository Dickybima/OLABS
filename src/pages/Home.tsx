import { t } from '../lib/i18n'
import { ChartNoAxesColumn, Flame, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CoinCard, CoinImage, Official } from '../components/Bits'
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
] as const

const groups = ['All pairs', 'Crypto', 'Stocks'] as const

export default function Home() {
  useTitle()
  const [params, setParams] = useSearchParams()
  const tab = tabs.find((x) => x.id === params.get('sort')) ?? tabs[0]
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
        <div>
          <h1>{t('Where bold ideas become live markets.')}</h1>
          <p>{t('Create your coin, pair it with OKB, Bitcoin or stocks like NVIDIA, and get paid each time someone trades it.')}</p>
          <div className="hero-actions"><Link className="btn large" to="/create">{t('Launch')}</Link><Link className="btn outline large" to="/docs">{t('How it works')}</Link></div>
        </div>
        <LogoObject spin className="hero-logo" />
      </section>
      {(!coins.data || newest.length > 0) && <section className="latest" aria-labelledby="latest">
        <h2 id="latest">{t('Just launched')}</h2>
        {newest.map((c) => (
          <Link key={c.address} to={`/coin/${c.address}`}>
            <CoinImage image={c.image} seed={c.address} name="" />
            <span className="clip"><b>{c.name}</b> <Official coin={c.address} /><br /><span className="muted">{t('{0} ago', ago(c.createdAt))}</span></span>
            <span className="end">{usd(c.marketCapUsd)}</span>
          </Link>
        ))}
      </section>}
      <dl className="stats">
        <div><dt>{t('Volume')}</dt><dd>{s ? usd(s.volume) : '–'}</dd></div>
        <div><dt>{t('Creator earnings')}</dt><dd>{s ? usd(s.earnings) : '–'}</dd></div>
        <div><dt>{t('Tokens launched')}</dt><dd>{s ? count(s.launched) : '–'}</dd></div>
        <div><dt>{t('Trades')}</dt><dd>{s ? count(s.trades) : '–'}</dd></div>
      </dl>
      <section aria-label={t('Coins')}>
        <div className="chips">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={`chip ${id}`} aria-pressed={tab.id === id} onClick={() => update('sort', id)}>
              <i><Icon size={14} aria-hidden="true" /></i>{t(label)}
            </button>
          ))}
          <div className="ranges pair-filter">{groups.map((g) => <button type="button" key={g} aria-pressed={pairs === g} onClick={() => update('pairs', g)}>{t(g)}</button>)}</div>
        </div>
        {coins.error && <div className="empty"><p>{t('Unable to load coins.')}</p><button type="button" className="btn outline" onClick={coins.reload}>{t('Try again')}</button></div>}
        {shown?.length === 0 && <div className="empty"><p className="muted">{t(coins.data?.length ? 'No coins with these pairs yet.' : 'No coins yet. Be the first.')}</p><Link className="btn" to="/create">{t('Launch one')}</Link></div>}
        <div className="coins">
          {shown ? shown.map((c) => <CoinCard key={c.address} coin={c} />)
            : !coins.error && Array.from({ length: 6 }, (_, i) => <div key={i} className="coin-card skeleton" />)}
        </div>
      </section>
    </main>
  )
}
