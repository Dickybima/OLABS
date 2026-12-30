import { t } from '../lib/i18n'
import { BadgeCheck, Check, Copy, Mail, Wallet } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { config, getPairing } from '../config'
import { adapter } from '../lib/adapter'
import { count, percent, short, usd } from '../lib/format'
import { useAccount } from '../lib/hooks'
import { tokenIcons, tokenMarks } from '../lib/tokenIcons'
import type { Coin } from '../lib/types'
import { messageOf, useToast } from './Toast'

const palettes = [['#2f5bff', '#ffd23f', '#f4f1ea'], ['#ff6b4a', '#1d1d2b', '#ffe3d3'], ['#0c8f6a', '#f7c8dd', '#eaf6ef'], ['#7a3ff2', '#ffb03a', '#efe9ff'], ['#f2a900', '#17324d', '#fff4d6'], ['#d92f6a', '#9fd8ff', '#ffe9f0']]

/** Marks the project's own coin; shows nothing for any other. */
export function Official({ coin, icon }: { coin: string; icon?: boolean }) {
  if (coin.toLowerCase() !== config.officialCoin.toLowerCase()) return null
  return <span className={icon ? 'official icon' : 'official'} role="img" aria-label={t('Official {0} coin', config.brand)} title={t('Official {0} coin', config.brand)}><BadgeCheck size={14} aria-hidden="true" />{!icon && t('Official')}</span>
}

/** Coin image, or a geometric placeholder derived from its address. */
export function CoinImage({ image, seed, name }: { image?: string; seed: string; name: string }) {
  const [broken, setBroken] = useState<string>()
  if (image && image !== broken) return <img className="coin-img" src={image} alt={name} loading="lazy" onError={() => setBroken(image)} />
  let h = 7
  for (const ch of seed) h = (h * 33 + ch.charCodeAt(0)) >>> 0
  const [a, b, bg] = palettes[h % palettes.length]
  const cell = (i: number) => {
    const x = (i % 2) * 40, y = Math.floor(i / 2) * 40, kind = (h >>> (i * 4 + 3)) % 4, turn = ((h >>> (i * 3 + 5)) % 4) * 90
    const fill = i % 3 ? a : b
    return (
      <g key={i} transform={`translate(${x} ${y}) rotate(${turn} 20 20)`}>
        {kind === 0 && <circle cx="20" cy="20" r="20" fill={fill} />}
        {kind === 1 && <path d="M0 0A40 40 0 0 1 40 40H0Z" fill={fill} />}
        {kind === 2 && <path d="M0 0H40V20A20 20 0 0 1 0 20Z" fill={fill} />}
        {kind === 3 && <><rect width="40" height="40" fill={fill} /><circle cx="20" cy="20" r="9" fill={bg} /></>}
      </g>
    )
  }
  return <svg className="coin-img" viewBox="0 0 80 80" role="img" aria-label={name}><rect width="80" height="80" fill={bg} />{[0, 1, 2, 3].map(cell)}</svg>
}

export function PairIcon({ symbol }: { symbol: string }) {
  const paths = tokenIcons[symbol]
  const mark = tokenMarks[symbol] ?? symbol[0]
  return (
    <span className="pair-icon" style={{ background: getPairing(symbol).color }} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="#fff">
        {paths ? <g fillRule="evenodd" transform={getPairing(symbol).group === 'Stocks' ? 'translate(5.4 5.4) scale(.55)' : 'translate(2.4 2.4) scale(.8)'}>{paths.map((d) => <path key={d} d={d} />)}</g>
          : <text x="12" y={mark.length > 1 ? 15.2 : 17} textAnchor="middle" fontSize={mark.length > 1 ? 9 : 14} fontWeight="700">{mark}</text>}
      </svg>
    </span>
  )
}

export const Change = ({ value }: { value: number | null }) =>
  value === null ? <span className="muted">{t('New')}</span> : <span className={value >= 0 ? 'up' : 'down'}>{percent(value)}</span>

export const CoinCard = ({ coin }: { coin: Coin }) => (
  <Link className="coin-card" to={`/coin/${coin.address}`}>
    <CoinImage image={coin.image} seed={coin.address} name="" />
    <div className="coin-card-body">
      <div className="row"><span className="named"><strong className="clip">{coin.name}</strong><Official coin={coin.address} /></span><Change value={coin.change24h} /></div>
      <span className="muted under"><span className="clip">${coin.symbol}</span><span className="pair-tag"><PairIcon symbol={coin.pairing} />{coin.pairing}</span></span>
      <dl className="mini">
        <div><dt>{t('Market cap')}</dt><dd>{usd(coin.marketCapUsd)}</dd></div>
        <div><dt>{t('24h volume')}</dt><dd>{usd(coin.volume24hUsd)}</dd></div>
        <div><dt>{t('Holders')}</dt><dd>{count(coin.holders)}</dd></div>
      </dl>
    </div>
  </Link>
)

export function CopyAddress({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  const toast = useToast()
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast(t('Could not copy the address')) }
  }
  return <button type="button" className="copy" onClick={copy} aria-label={t('Copy address {0}', value)}>{short(value)}{done ? <Check size={14} /> : <Copy size={14} />}</button>
}

/** Opens this page inside a phone wallet's own browser, or leads to its download page. */
const openIn = () => {
  const { href, host, pathname } = window.location
  return [
    { name: 'OKX Wallet', url: `https://www.okx.com/download?deeplink=${encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encodeURIComponent(href)}`)}` },
    { name: 'MetaMask', url: `https://metamask.app.link/dapp/${host}${pathname}` },
  ]
}

export function ConnectButton({ className = 'btn dark' }: { className?: string }) {
  const account = useAccount()
  const toast = useToast()
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [privy, setPrivy] = useState(false)
  const [options, setOptions] = useState<NonNullable<ReturnType<NonNullable<typeof adapter.wallets>>>>([])
  if (account) return null
  const open = (how: 'wallet' | 'email') => { dialog.current?.close(); adapter.signIn!.open(how) }
  const connect = async (wallet?: string) => {
    dialog.current?.close()
    setBusy(true)
    try { await adapter.connect(wallet) } catch (e) { toast(messageOf(e)) } finally { setBusy(false) }
  }
  const start = async () => {
    if (adapter.signIn) {
      setBusy(true)
      const ready = await adapter.signIn.ready()
      setBusy(false)
      if (ready) { setPrivy(true); return dialog.current?.showModal() }
    }
    const list = adapter.wallets?.()
    if (!list || list.length === 1) return connect(list?.[0].id)
    setOptions(list)
    dialog.current?.showModal()
  }
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={start}>{t(busy ? 'Connecting…' : 'Connect wallet')}</button>
      <dialog ref={dialog} className="panel wallets" aria-label={t('Connect a wallet')} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        {privy ? (
          <>
            <h2>{t('Connect to {0}', config.brand)}</h2>
            <button type="button" className="choice" onClick={() => open('wallet')}><Wallet size={22} aria-hidden="true" /><span><b>{t('Use a wallet')}</b><small>{t('OKX Wallet, MetaMask and more')}</small></span></button>
            <button type="button" className="choice" onClick={() => open('email')}><Mail size={22} aria-hidden="true" /><span><b>{t('Use your email')}</b><small>{t('We’ll set up a wallet for you')}</small></span></button>
          </>
        ) : (
          <>
            <h2>{t(options.length ? 'Choose a wallet' : 'No wallet found')}</h2>
            {!options.length && <p className="muted">{t('Open this page in a wallet app, or install one.')}</p>}
            {options.map((o) => <button type="button" key={o.id} className="btn outline full" onClick={() => connect(o.id)}>{o.icon && <img src={o.icon} alt="" width="22" height="22" />}{o.name}</button>)}
            {!options.length && openIn().map((o) => <a key={o.name} className="btn outline full" href={o.url} target="_blank" rel="noopener noreferrer">{o.name}</a>)}
          </>
        )}
        <button type="button" className="text-btn" onClick={() => dialog.current?.close()}>{t('Close')}</button>
      </dialog>
    </>
  )
}
