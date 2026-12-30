import { Moon, Search, Sun } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { config } from '../config'
import { adapter } from '../lib/adapter'
import { short, usd } from '../lib/format'
import { useAccount, useLoad } from '../lib/hooks'
import { CoinImage, ConnectButton } from './Bits'

export const Logo = () => (
  <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
    <circle cx="14" cy="18" r="9" fill="none" stroke="currentColor" strokeWidth="6" /><circle cx="27" cy="5" r="4" fill="currentColor" />
  </svg>
)

/** Large rendered version of the logo behind the page header. */
export const Ring = () => (
  <svg className="ring" viewBox="0 0 600 560" aria-hidden="true">
    <defs>
      <linearGradient id="r1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--ring-hi)" /><stop offset=".55" stopColor="var(--ring-mid)" /><stop offset="1" stopColor="var(--ring-lo)" /></linearGradient>
      <linearGradient id="r2" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stopColor="var(--ring-hi)" /><stop offset="1" stopColor="var(--ring-lo)" /></linearGradient>
      <radialGradient id="r3" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="var(--ring-hi)" /><stop offset="1" stopColor="var(--ring-lo)" /></radialGradient>
    </defs>
    <g transform="rotate(-24 300 260)">
      <ellipse cx="300" cy="284" rx="214" ry="176" fill="none" stroke="var(--ring-lo)" strokeWidth="112" />
      <ellipse cx="300" cy="260" rx="214" ry="176" fill="none" stroke="url(#r1)" strokeWidth="112" />
      <ellipse cx="300" cy="260" rx="160" ry="122" fill="none" stroke="url(#r2)" strokeWidth="5" />
      <ellipse cx="300" cy="260" rx="268" ry="230" fill="none" stroke="var(--ring-hi)" strokeWidth="3" />
    </g>
    <circle cx="545" cy="70" r="58" fill="url(#r3)" />
  </svg>
)

export function Ticker() {
  const { data } = useLoad(async () => {
    const [trades, coins] = await Promise.all([adapter.recentTrades(), adapter.listCoins()])
    return trades.slice(0, 14).flatMap((t) => { const coin = coins.find((c) => c.address === t.coin); return coin ? [{ t, coin }] : [] })
  }, 'ticker')
  const items = (hidden: boolean) => (
    <div className="ticker-set" aria-hidden={hidden || undefined}>
      {data?.map(({ t, coin }) => (
        <Link key={t.id} to={`/coin/${coin.address}`} tabIndex={hidden ? -1 : undefined}>
          <CoinImage image={coin.image} seed={coin.address} name="" />
          <span className="muted">{short(t.trader)}</span>
          <span className={t.side === 'buy' ? 'up' : 'down'}>{t.side === 'buy' ? 'bought' : 'sold'}</span>
          {usd(t.usd)} of <b>${coin.symbol}</b>
        </Link>
      ))}
    </div>
  )
  return (
    <div className="ticker" aria-label="Recent trades" role="region">
      {config.demo && <span className="demo-tag">Demo data</span>}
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
        <input type="search" aria-label="Search coins, addresses or creators" placeholder="Search coins, CA, creators" value={query}
          onFocus={() => setOpen(true)} onChange={(e) => { setQuery(e.target.value); setOpen(true) }} />
      </form>
      {open && q && (
        <div className="popover">
          {found.map((c) => (
            <Link key={c.address} to={`/coin/${c.address}`}>
              <CoinImage image={c.image} seed={c.address} name="" /><span className="clip"><b>{c.name}</b> <span className="muted">${c.symbol}</span></span><span>{usd(c.marketCapUsd)}</span>
            </Link>
          ))}
          {!found.length && <p className="muted">No coins match “{query.trim()}”.</p>}
        </div>
      )}
    </div>
  )
}

export function Header() {
  const account = useAccount()
  return (
    <header className="header wrap">
      <Link to="/" className="logo" aria-label={`${config.brand} home`}><Logo /></Link>
      <SearchBox />
      <nav aria-label="Main">
        <Link className="btn" to="/create">Launch</Link>
        {account ? <Link className="btn dark" to="/profile">{short(account)}</Link> : <ConnectButton />}
      </nav>
    </header>
  )
}

export function Footer() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'light')
  const dark = theme === 'dark'
  const toggle = () => {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('olabs.theme', next) } catch { /* not persisted */ }
    setTheme(next)
  }
  return (
    <footer className="footer">
      <div className="wrap">
        <button type="button" className="theme" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={toggle}>
          <Moon size={16} /><Sun size={16} /><span className="knob">{dark ? <Moon size={16} /> : <Sun size={16} />}</span>
        </button>
        <span className="muted">{config.demo ? 'Preview build. Coins, balances and trades are simulated.' : `© ${config.brand}`}</span>
      </div>
    </footer>
  )
}
