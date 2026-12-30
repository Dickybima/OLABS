import { t } from '../lib/i18n'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CoinCard, CoinImage, ConnectButton, CopyAddress, PairIcon, Official } from '../components/Bits'
import { messageOf, useToast } from '../components/Toast'
import { config, getPairing } from '../config'
import { adapter } from '../lib/adapter'
import { amount, usd } from '../lib/format'
import { useAccount, useLoad, useTitle } from '../lib/hooks'

export default function Profile() {
  useTitle(t('Your profile'))
  const account = useAccount()
  const toast = useToast()
  const [busy, setBusy] = useState('')
  const [showStocks, setShowStocks] = useState(false)
  const { data: wallet } = useLoad(() => adapter.portfolio(), `portfolio:${account}`)
  const { data: coins } = useLoad(() => adapter.listCoins(), 'coins')
  if (!account) return <main className="wrap empty tall"><h1>{t('Your profile')}</h1><p className="muted">{t('Connect a wallet to see your coins and earnings.')}</p><ConnectButton className="btn large" /></main>
  const assets = Object.entries(wallet?.assets ?? {}).filter(([s]) => showStocks || getPairing(s).group === 'Crypto')
  const created = coins?.filter((c) => c.creator.toLowerCase() === account.toLowerCase()) ?? []
  const held = coins?.filter((c) => (wallet?.coins[c.address] ?? 0) > 0) ?? []
  const exportKey = adapter.signIn?.exportKey()
  const claimable = wallet?.claimableUsd ?? 0
  const claim = async () => {
    setBusy(t('Claiming…'))
    try { toast(t('Claimed {0}', usd(await adapter.claim(setBusy)))) } catch (e) { toast(messageOf(e)) } finally { setBusy('') }
  }
  return (
    <main className="wrap stack page">
      <div className="row"><h1><CopyAddress value={account} /></h1>{exportKey && <button type="button" className="btn outline" onClick={() => exportKey().catch((e) => toast(messageOf(e)))}>{t('Export private key')}</button>}<button type="button" className="btn outline" onClick={() => adapter.disconnect().catch((e) => toast(messageOf(e)))}>{t('Disconnect')}</button></div>
      {exportKey && <p className="muted funding">{t('To start trading, send OKB to this address on {0}. Export the private key to keep a backup of your own.', config.network.name)}</p>}
      <div className="profile-top">
        <section className="panel earn"><h2>{t('Claimable earnings')}</h2><strong className="huge">{usd(claimable)}</strong><button type="button" className="btn" disabled={claimable <= 0 || Boolean(busy)} onClick={claim}>{busy || t('Claim')}</button></section>
        <section className="panel"><div className="row"><h2>{t('Balances')}</h2><button type="button" className="text-btn" aria-expanded={showStocks} onClick={() => setShowStocks(!showStocks)}>{t(showStocks ? 'Hide stocks' : 'Show stocks')}</button></div><dl className="lines assets">{assets.map(([s, n]) => <div key={s}><dt className="inline"><PairIcon symbol={s} />{s}</dt><dd>{amount(n)}</dd></div>)}</dl></section>
      </div>
      <section className="panel">
        <h2>{t('Holdings')}</h2>
        {held.length ? held.map((c) => (
          <Link className="holding" key={c.address} to={`/coin/${c.address}`}><CoinImage image={c.image} seed={c.address} name="" /><span className="clip"><b>{c.name}</b> <Official coin={c.address} /><br /><span className="muted">{amount(wallet!.coins[c.address])} {c.symbol}</span></span><span className="end">{usd(wallet!.coins[c.address] * c.priceUsd)}</span></Link>
        )) : <p className="muted">{t('Coins you buy will appear here.')}</p>}
      </section>
      <section><h2>{t('Launched by you')}</h2>
        {created.length ? <div className="coins">{created.map((c) => <CoinCard key={c.address} coin={c} />)}</div>
          : <div className="panel empty"><p className="muted">{t('You haven’t launched a coin yet.')}</p><Link className="btn" to="/create">{t('Launch a coin')}</Link></div>}
      </section>
    </main>
  )
}
