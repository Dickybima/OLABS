import { Moon, Search, Sun } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { config } from '../config'
import { adapter } from '../lib/adapter'
import { short, usd } from '../lib/format'
import { useAccount, useLoad } from '../lib/hooks'
import { CoinImage, ConnectButton } from './Bits'

/** The OLABS mark: three linked nodes. Drawn in the current text colour. */
export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg viewBox="230 222 800 800" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M358 492L900 392L649 852Z" fill="none" stroke="currentColor" strokeWidth="41" />
    <circle cx="358" cy="492" r="107" /><circle cx="900" cy="392" r="109" /><circle cx="649" cy="852" r="109" />
  </svg>
)

const nodes = [[358, 492, 107], [900, 392, 109], [649, 852, 109]]

/** Large rendered version of the logo behind the page header. */
export const LogoObject = ({ home }: { home: boolean }) => (
  <svg className={`logo-object ${home ? 'home' : ''}`} viewBox="230 262 800 720" aria-hidden="true">
    <defs>
      <radialGradient id="node" cx=".34" cy=".28" r=".78"><stop offset="0" stopColor="var(--obj-hi)" /><stop offset=".5" stopColor="var(--obj-mid)" /><stop offset="1" stopColor="var(--obj-lo)" /></radialGradient>
    </defs>
    {nodes.map(([x, y], i) => {
      const [x2, y2] = nodes[(i + 1) % 3]
      return (
        <g key={i} strokeLinecap="round">
          <line x1={x} y1={y} x2={x2} y2={y2} stroke="var(--obj-lo)" strokeWidth="44" />
          <line x1={x - 3} y1={y - 5} x2={x2 - 3} y2={y2 - 5} stroke="var(--obj-mid)" strokeWidth="28" />
          <line x1={x - 5} y1={y - 9} x2={x2 - 5} y2={y2 - 9} stroke="var(--obj-hi)" strokeWidth="8" />
        </g>
      )
    })}
    {nodes.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy} r={r} fill="url(#node)" />)}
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
      <Link to="/" className="logo" aria-label={`${config.brand} home`}><Logo /><span>{config.brand}</span></Link>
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
        <span className="built">Built on <b>{config.network.name}</b></span>
      </div>
    </footer>
  )
}
