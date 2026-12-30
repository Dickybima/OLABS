import { getLang, setLang, t, type Lang } from '../lib/i18n'
import { Moon, Search, Sun } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { config } from '../config'
import { adapter } from '../lib/adapter'
import { short, usd } from '../lib/format'
import { useAccount, useLoad } from '../lib/hooks'
import { CoinImage, ConnectButton, Official } from './Bits'

/** The OLABS mark: three linked nodes. Drawn in the current text colour. */
export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg viewBox="230 222 800 800" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M358 492L900 392L649 852Z" fill="none" stroke="currentColor" strokeWidth="41" />
    <circle cx="358" cy="492" r="107" /><circle cx="900" cy="392" r="109" /><circle cx="649" cy="852" r="109" />
  </svg>
)

export function Ticker() {
  const { data } = useLoad(async () => {
    const [trades, coins] = await Promise.all([adapter.recentTrades(), adapter.listCoins()])
    return trades.slice(0, 14).flatMap((trade) => { const coin = coins.find((c) => c.address === trade.coin); return coin ? [{ trade, coin }] : [] })
  }, 'ticker')
  const items = (hidden: boolean) => (
    <div className="ticker-set" aria-hidden={hidden || undefined}>
      {data?.map(({ trade, coin }) => (
        <Link key={trade.id} to={`/coin/${coin.address}`} tabIndex={hidden ? -1 : undefined}>
          <CoinImage image={coin.image} seed={coin.address} name="" />
          <span className="muted">{short(trade.trader)}</span>
          <span className={trade.side === 'buy' ? 'up' : 'down'}>{t(trade.side === 'buy' ? 'bought' : 'sold')}</span>
          {t('{0} of', usd(trade.usd))} <b>${coin.symbol}</b><Official coin={coin.address} icon />
        </Link>
      ))}
    </div>
  )
  return (
    <div className="ticker" aria-label={t('Recent trades')} role="region">
      {config.demo && <span className="demo-tag">{t('Demo data')}</span>}
      <div className="ticker-window"><div className="ticker-track">{items(false)}{items(true)}</div></div>
    </div>
  )
}

function SearchBox() {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { data } = useLoad(() => adapter.listCoins(), 'search')
  const q = query.trim().toLowerCase().replace(/^\$/, '')
  const found = q ? (data ?? []).filter((c) => [c.name, c.symbol, c.address, c.creator].some((v) => v.toLowerCase().includes(q))).slice(0, 6) : []
  useEffect(() => { setOpen(false); setQuery('') }, [pathname])
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return (
    <div className="search" ref={box} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <form onSubmit={(e) => { e.preventDefault(); if (found[0]) navigate(`/coin/${found[0].address}`) }}>
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label={t('Search coins, addresses or creators')} placeholder={t('Search coins, CA, creators')} value={query}
          onFocus={() => setOpen(true)} onChange={(e) => { setQuery(e.target.value); setOpen(true) }} />
      </form>
      {open && q && (
        <div className="popover">
          {found.map((c) => (
            <Link key={c.address} to={`/coin/${c.address}`}>
              <CoinImage image={c.image} seed={c.address} name="" /><span className="clip"><b>{c.name}</b> <span className="muted">${c.symbol}</span> <Official coin={c.address} /></span><span>{usd(c.marketCapUsd)}</span>
            </Link>
          ))}
          {!found.length && <p className="muted">{t('No coins match “{0}”.', query.trim())}</p>}
        </div>
      )}
    </div>
  )
}

function ThemeSwitch() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'light')
  const dark = theme === 'dark'
  const toggle = () => {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('olabs.theme', next) } catch { /* not persisted */ }
    setTheme(next)
  }
  return (
    <button type="button" className="theme" role="switch" aria-checked={dark} aria-label={t('Dark mode')} title={t(dark ? 'Dark' : 'Light')} onClick={toggle}>
      <Moon size={16} /><Sun size={16} /><span className="knob">{dark ? <Moon size={16} /> : <Sun size={16} />}</span>
    </button>
  )
}

const languages: [Lang, string, string][] = [['en', 'EN', 'English'], ['zh', '中文', '中文']]
const LanguagePicker = () => (
  <div className="langs" role="group" aria-label={t('Language')}>
    {languages.map(([id, label, name]) => <button type="button" key={id} lang={id} aria-label={name} aria-pressed={getLang() === id} onClick={() => setLang(id)}>{label}</button>)}
  </div>
)

export function Header() {
  const account = useAccount()
  return (
    <header className="header wrap">
      <Link to="/" className="logo" aria-label={t('{0} home', config.brand)}><Logo /><span>{config.brand}</span></Link>
      <SearchBox />
      <LanguagePicker />
      <nav aria-label={t('Main')}>
        <Link className="btn" to="/create">{t('Launch')}</Link>
        {account ? <Link className="btn dark" to="/profile">{short(account)}</Link> : <ConnectButton />}
      </nav>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <span className="muted">{config.demo ? t('Preview build. Coins, balances and trades are simulated.') : `© ${config.brand}`}</span>
        <nav className="footer-links" aria-label={t('Footer')}>
          <Link to="/terms">{t('Terms')}</Link><Link to="/privacy">{t('Privacy')}</Link><Link to="/docs">{t('Docs')}</Link>
          {config.twitter && <a href={config.twitter} target="_blank" rel="noopener noreferrer" aria-label={`${config.brand} X`}>X</a>}
        </nav>
        <span className="built">{t('Built on')} <b>{config.network.name}</b></span>
        <ThemeSwitch />
      </div>
    </footer>
  )
}
