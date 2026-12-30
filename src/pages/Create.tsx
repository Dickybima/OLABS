import { getLang, t } from '../lib/i18n'
import { ChevronDown, ImagePlus, Image as ImageIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConnectButton, PairIcon } from '../components/Bits'
import PairPicker from '../components/PairPicker'
import { messageOf, useToast } from '../components/Toast'
import { config, explorerUrl, getPairing, isAddress, pairings } from '../config'
import { adapter } from '../lib/adapter'
import { rate, short, usd } from '../lib/format'
import { useAccount, useLoad, useTitle } from '../lib/hooks'

const types = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

/** Images are stored on the blockchain with the coin, so they are shrunk to about 11KB. Animated files keep their first frame. */
const MAX_IMAGE = 15_000
async function readImage(file: File): Promise<string> {
  if (!types.includes(file.type)) throw new Error(t('Use a PNG, JPG, GIF or WebP image'))
  if (file.size > config.maxImageMb * 1024 * 1024) throw new Error(t('Image must be under {0}MB', config.maxImageMb))
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(t('That image could not be read')) })
  const side = Math.min(bitmap.width, bitmap.height), size = Math.min(256, side)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  bitmap.close()
  for (const width of [size, 192, 128]) {
    const small = document.createElement('canvas')
    small.width = small.height = Math.min(width, size)
    small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
    for (const quality of [0.85, 0.7, 0.5]) {
      // Browsers without WebP encoding return a PNG, which ignores quality.
      const url = [small.toDataURL('image/webp', quality), small.toDataURL('image/jpeg', quality)].find((u) => u.length <= MAX_IMAGE)
      if (url) return url
    }
  }
  throw new Error(t('That image is too detailed. Try a simpler one.'))
}
const isUrl = (v: string) => { try { return v.length <= 500 && new URL(v).protocol === 'https:' } catch { return false } }

const Fold = ({ title, note, open, children }: { title: string; note: ReactNode; open?: boolean; children: ReactNode }) => (
  <details className="fold" open={open}><summary><span>{title}</span><b className="inline">{note}</b><ChevronDown size={18} aria-hidden="true" /></summary><div>{children}</div></details>
)
const decimal = (text: string) => { const v = text.replace(',', '.'); return /^\d*\.?\d*$/.test(v) ? v : null }

/** What traders pay at least: the platform's cut plus the creator's minimum. */
const baseFee = config.creatorFeePercent + config.platformFeePercent

export default function Create() {
  useTitle(t('Launch your coin'))
  const account = useAccount()
  const navigate = useNavigate()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [upload, setUpload] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [drag, setDrag] = useState(false)
  const [name, setName] = useState('')
  const [symbol, setSymbol] = useState('')
  const [description, setDescription] = useState('')
  const [pairing, setPairing] = useState(pairings[0].symbol)
  const [links, setLinks] = useState({ website: '', x: '', telegram: '' })
  const [opening, setOpening] = useState('')
  const [recipient, setRecipient] = useState('')
  const [feeText, setFeeText] = useState(String(baseFee))
  const [buybackVest, setBuybackVest] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')
  const pair = getPairing(pairing)
  const openingBuy = Number(opening) || 0
  const fee = feeText ? Number(feeText) || 0 : baseFee
  const extraFee = Math.max(0, Number((fee - baseFee).toFixed(4)))
  const { data: share = 0, error: noPrice } = useLoad(() => adapter.openingBuyShare(pairing, openingBuy, extraFee), `${pairing}:${openingBuy}:${extraFee}`)

  const image = upload || (isUrl(imageUrl) ? imageUrl : '')
  const [brokenImage, setBrokenImage] = useState('')
  useEffect(() => { if (image && errors.image) setErrors(({ image: _, ...rest }) => rest) }, [image, errors.image])

  useEffect(() => setErrors(({ recipient: _r, opening: _o, fee: _f, ...rest }) => rest), [recipient, opening, feeText, pairing])

  const take = async (f?: File) => {
    if (!f) return
    try { setUpload(await readImage(f)); setImageUrl('') } catch (e) { toast(messageOf(e)) }
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!account || busy) return
    const bad: Record<string, string> = {}
    if (!image) bad.image = t(imageUrl ? 'Enter a full https:// image link' : 'Add an image for your coin')
    if (!name.trim()) bad.name = t('Give your coin a name')
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) bad.symbol = t('Use 2 to 10 letters or numbers')
    for (const [k, v] of Object.entries(links)) if (v.trim() && !isUrl(v.trim())) bad[k] = t('Enter a full https:// link')
    if (share > config.maxOpeningBuyPercent) bad.opening = t('The opening buy can take at most {0}% of supply', config.maxOpeningBuyPercent)
    if (recipient.trim() && !isAddress(recipient)) bad.recipient = t('Enter a valid wallet address')
    if (fee < baseFee || extraFee > config.maxExtraFeePercent) bad.fee = t('Set a fee from {0} to {1}', rate(baseFee), rate(baseFee + config.maxExtraFeePercent))
    setErrors(bad)
    const first = Object.keys(bad)[0]
    if (first) {
      const el = document.getElementById(first)
      el?.closest('details')?.setAttribute('open', '')
      el?.focus()
      return
    }
    setBusy(t('Launching…'))
    try {
      const address = await adapter.launch({
        name: name.trim(), symbol, description: description.trim(), image, pairing, openingBuy, extraFeePercent: extraFee, buybackVest,
        feeRecipient: recipient.trim() || account,
        links: Object.fromEntries(Object.entries(links).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
      }, setBusy)
      toast(t(config.demo ? '${0} is live in the demo' : '${0} is live', symbol))
      navigate(`/coin/${address}`)
    } catch (error) { toast(messageOf(error)); setBusy('') }
  }
  const lang = getLang()
  useEffect(() => setErrors({}), [lang])
  const issue = (key: string) => errors[key] && <span className="error" id={`${key}-error`}>{errors[key]}</span>
  const aria = (key: string) => ({ id: key, 'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? `${key}-error` : undefined })

  return (
    <main className="wrap">
      <form className="launch" onSubmit={submit} noValidate>
        <h1>{t('Launch your coin')}</h1>
        <div className="launch-grid">
          <div className="stack">
            <section className="panel">
              <h2>{t('Coin details')}</h2>
              <div className="upload-row">
                <button type="button" className={`upload ${drag ? 'drag' : ''}`} aria-label={t(image ? 'Change image' : 'Upload image')} onClick={() => file.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }}>
                  {image && image !== brokenImage ? <img src={image} alt="" onError={() => setBrokenImage(image)} /> : <><ImagePlus size={24} />{t('Upload')}</>}
                </button>
                <input ref={file} type="file" accept={types.join(',')} hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
                <div>
                  <label htmlFor="image" className="hint">{t('Upload, drag & drop, or paste a link.')}<br />{t('PNG, JPG, GIF or WebP, max {0}MB.', config.maxImageMb)}</label>
                  <input {...aria('image')} type="url" placeholder={t('Paste image URL')} value={imageUrl} onChange={(e) => { setImageUrl(e.target.value.trim()); setUpload('') }} />
                  {issue('image')}
                </div>
              </div>
              <label>{t('Name')}<input {...aria('name')} maxLength={32} placeholder={t('e.g. My Coin')} value={name} onChange={(e) => setName(e.target.value)} />{issue('name')}</label>
              <label>{t('Ticker')}<input {...aria('symbol')} maxLength={10} placeholder={t('e.g. COIN')} autoCapitalize="characters" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />{issue('symbol')}</label>
              <label><span>{t('Description')} <span className="muted">{t('(optional)')}</span></span><textarea rows={3} maxLength={500} placeholder={t('What’s your coin about?')} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
              <Fold title={t('Social links')} note={t('Optional')}>
                {([['website', 'Website', 'https://example.com'], ['x', 'X', 'https://x.com/yourcoin'], ['telegram', 'Telegram', 'https://t.me/yourcoin']] as const).map(([k, label, hint]) => (
                  <label key={k}>{k === 'website' ? t('Website') : label}<input {...aria(k)} type="url" placeholder={hint} value={links[k]} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} />{issue(k)}</label>
                ))}
              </Fold>
            </section>

            <section className="panel">
              <h2>{t('Trading')}</h2>
              <div className="group"><span id="pair-label">{t('Trading pair')}</span><PairPicker value={pairing} onChange={setPairing} /></div>
              <p className="hint pair-note">
                {pair.group === 'Stocks' && `${t('Tokenised stock issued by xStocks. Not offered to US persons or in restricted countries.')} `}
                {Number(pair.address) === 0 ? t('{0} is the native coin of {1}.', pair.symbol, config.network.name) : <a href={explorerUrl(pair.address)} target="_blank" rel="noopener noreferrer">{t('Contract {0}', short(pair.address))}</a>}
              </p>
              <label>{t('Opening buy')}
                <span className="field"><input {...aria('opening')} inputMode="decimal" autoComplete="off" placeholder="0" value={opening} onChange={(e) => { const v = decimal(e.target.value); if (v !== null) setOpening(v) }} /><PairIcon symbol={pairing} /></span>
                {issue('opening') || (openingBuy > 0 && noPrice && <span className="error">{noPrice}</span>) || (openingBuy > 0 && <span className="hint">{t('About {0} of supply. Maximum {1}%.', rate(share), config.maxOpeningBuyPercent)}</span>)}
              </label>
              <div>
                <Fold title={t('Fee recipient')} note={recipient.trim() ? short(recipient.trim()) : account ? t('You ({0})', short(account)) : t('You')}>
                  <label>{t('Wallet address')}<span className="field"><input {...aria('recipient')} autoComplete="off" placeholder={t('Leave empty to use your wallet')} value={recipient} onChange={(e) => setRecipient(e.target.value)} /></span>{issue('recipient')}</label>
                </Fold>
                <Fold title={t('Creator fee')} note={rate(fee)} open>
                  <label>{t('Fee on every trade')}<span className="field"><input {...aria('fee')} inputMode="decimal" autoComplete="off" placeholder={String(baseFee)} value={feeText} onChange={(e) => { const v = decimal(e.target.value); if (v !== null) setFeeText(v) }} /><span className="muted">%</span></span>{issue('fee')}</label>
                  <dl className="lines fees">
                    <div><dt>{t('{0} cut', config.brand)}</dt><dd>{rate(config.platformFeePercent)}</dd></div>
                    <div><dt>{t(recipient.trim() ? 'Recipient gets' : 'You get')}</dt><dd>{rate(Math.max(0, fee - config.platformFeePercent))}</dd></div>
                  </dl>
                </Fold>
              </div>
              <label className="check"><input type="checkbox" checked={buybackVest} onChange={(e) => setBuybackVest(e.target.checked)} /><span>{t('Buyback & vest')}{buybackVest && <span className="hint">{t('Creator fees buy the coin back, and those coins are released to the fee recipient over {0}.', t(config.vestingLabel))}</span>}</span></label>
            </section>
          </div>

          <aside className="preview">
            <section className="panel">
              <h2 className="muted">{t('Preview')}</h2>
              <div className="preview-img">{image && image !== brokenImage ? <img src={image} alt="" /> : <><ImageIcon size={30} />{t('Your coin image')}</>}</div>
              <h3 className="clip">{name || t('Your coin')}</h3><span className="muted">${symbol || t('TICKER')}</span>
              <dl className="lines">
                <div><dt>{t('Network')}</dt><dd>{config.network.name}</dd></div>
                <div><dt>{t('Trading pair')}</dt><dd className="inline"><PairIcon symbol={pairing} />{pairing}</dd></div>
                <div><dt>{t('Opening market cap')}</dt><dd>{usd(config.startingMarketCapUsd)}</dd></div>
                <div><dt>{t('Launch fee')}</dt><dd className="inline">{config.launchFee.amount ? <>{config.launchFee.amount}<PairIcon symbol={config.launchFee.symbol} /></> : t('Gas only')}</dd></div>
              </dl>
            </section>
            {account ? <button className="btn large full" disabled={Boolean(busy)}>{busy || t('Launch token')}</button> : <ConnectButton className="btn large full" />}
          </aside>
        </div>
      </form>
    </main>
  )
}
