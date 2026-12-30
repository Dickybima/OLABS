import { ChevronDown, ImagePlus, Image as ImageIcon, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConnectButton, PairIcon } from '../components/Bits'
import { messageOf, useToast } from '../components/Toast'
import { config, isAddress, pairings } from '../config'
import { adapter } from '../lib/adapter'
import { amount, short } from '../lib/format'
import { useAccount, useLoad, useTitle } from '../lib/hooks'

const groups = ['Popular', 'Crypto', 'Stocks'] as const
const types = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

/** Shrinks uploads to a 512px WebP so they fit in browser storage. Animated files keep their first frame. */
async function readImage(file: File): Promise<string> {
  if (!types.includes(file.type)) throw new Error('Use a PNG, JPG, GIF or WebP image')
  if (file.size > config.maxImageMb * 1024 * 1024) throw new Error(`Image must be under ${config.maxImageMb}MB`)
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That image could not be read') })
  const side = Math.min(bitmap.width, bitmap.height), size = Math.min(512, side)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  bitmap.close()
  return canvas.toDataURL('image/webp', 0.85)
}
const isUrl = (v: string) => { try { return new URL(v).protocol === 'https:' } catch { return false } }

const Fold = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => (
  <details className="fold"><summary><b>{title}</b><span className="muted">{note}</span><ChevronDown size={18} aria-hidden="true" /></summary><div>{children}</div></details>
)
const Slider = ({ label, value, max, step = 1, onChange }: { label: string; value: number; max: number; step?: number; onChange: (n: number) => void }) => (
  <label className="slider"><span className="row">{label}<b>{value}%</b></span><input type="range" min="0" max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
)

export default function Create() {
  useTitle('Launch your coin')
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
  const [group, setGroup] = useState<(typeof groups)[number]>('Popular')
  const [find, setFind] = useState('')
  const [links, setLinks] = useState({ website: '', x: '', telegram: '' })
  const [others, setOthers] = useState<{ id: number; address: string; percent: string }[]>([])
  const [buyback, setBuyback] = useState(0)
  const [prebuy, setPrebuy] = useState(0)
  const [vesting, setVesting] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const nextId = useRef(1)
  const { data: cost } = useLoad(() => adapter.prebuyCost(pairing, prebuy), `${pairing}:${prebuy}`)

  const image = upload || (isUrl(imageUrl) ? imageUrl : '')
  const mine = Math.round((100 - others.reduce((s, o) => s + (Number(o.percent) || 0), 0)) * 100) / 100
  const q = find.trim().toLowerCase()
  const options = pairings.filter((p) => q ? `${p.symbol} ${p.name}`.toLowerCase().includes(q) : group === 'Popular' ? p.popular : p.group === group)
  const [brokenImage, setBrokenImage] = useState('')
  useEffect(() => { if (image && errors.image) setErrors(({ image: _, ...rest }) => rest) }, [image, errors.image])

  useEffect(() => setErrors(({ recipients: _, ...rest }) => rest), [others])

  const take = async (f?: File) => {
    if (!f) return
    try { setUpload(await readImage(f)); setImageUrl('') } catch (e) { toast(messageOf(e)) }
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!account || busy) return
    const bad: Record<string, string> = {}
    if (!image) bad.image = imageUrl ? 'Enter a full https:// image link' : 'Add an image for your coin'
    if (!name.trim()) bad.name = 'Give your coin a name'
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) bad.symbol = 'Use 2 to 10 letters or numbers'
    for (const [k, v] of Object.entries(links)) if (v.trim() && !isUrl(v.trim())) bad[k] = 'Enter a full https:// link'
    const used = new Set([account.toLowerCase()])
    for (const o of others) {
      const a = o.address.trim().toLowerCase()
      if (!isAddress(a)) bad.recipients = 'Enter a valid wallet address for each receiver'
      else if (used.has(a)) bad.recipients = 'Each receiver can only be added once'
      else if (!(Number(o.percent) > 0)) bad.recipients = 'Each receiver needs a share above 0%'
      used.add(a)
    }
    if (mine < 0) bad.recipients = 'Shares add up to more than 100%'
    setErrors(bad)
    const first = Object.keys(bad)[0]
    if (first) {
      const el = document.getElementById(first)
      el?.closest('details')?.setAttribute('open', '')
      el?.focus()
      return
    }
    setBusy(true)
    try {
      const address = await adapter.launch({
        name: name.trim(), symbol, description: description.trim(), image, pairing, buybackPercent: buyback, prebuyPercent: prebuy, vestingPercent: vesting,
        recipients: [...(mine > 0 ? [{ address: account, percent: mine }] : []), ...others.map((o) => ({ address: o.address.trim(), percent: Number(o.percent) }))],
        links: Object.fromEntries(Object.entries(links).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
      })
      toast(`$${symbol} is live${config.demo ? ' in the demo' : ''}`)
      navigate(`/coin/${address}`)
    } catch (error) { toast(messageOf(error)); setBusy(false) }
  }
  const issue = (key: string) => errors[key] && <span className="error" id={`${key}-error`}>{errors[key]}</span>
  const aria = (key: string) => ({ id: key, 'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? `${key}-error` : undefined })

  return (
    <main className="wrap">
      <form className="launch" onSubmit={submit} noValidate>
        <h1>Launch your coin</h1>
        <div className="launch-grid">
          <div className="stack">
            <section className="panel">
              <h2>Coin</h2>
              <div className="upload-row">
                <button type="button" className={`upload ${drag ? 'drag' : ''}`} aria-label={image ? 'Change image' : 'Upload image'} onClick={() => file.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }}>
                  {image && image !== brokenImage ? <img src={image} alt="" onError={() => setBrokenImage(image)} /> : <><ImagePlus size={24} />Upload</>}
                </button>
                <input ref={file} type="file" accept={types.join(',')} hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
                <div>
                  <label htmlFor="image" className="hint">Upload, drag &amp; drop, or paste a link.<br />PNG, JPG, GIF or WebP, max {config.maxImageMb}MB.</label>
                  <input {...aria('image')} type="url" placeholder="Paste image URL" value={imageUrl} onChange={(e) => { setImageUrl(e.target.value.trim()); setUpload('') }} />
                  {issue('image')}
                </div>
              </div>
              <label>Name<input {...aria('name')} maxLength={32} placeholder="e.g. My Coin" value={name} onChange={(e) => setName(e.target.value)} />{issue('name')}</label>
              <label>Ticker<input {...aria('symbol')} maxLength={10} placeholder="e.g. COIN" autoCapitalize="characters" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />{issue('symbol')}</label>
              <label><span>Description <span className="muted">(optional)</span></span><textarea rows={3} maxLength={500} placeholder="What’s your coin about?" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
            </section>

            <section className="panel">
              <h2>Pairing</h2><p className="hint">Choose how you want fees to be paid.</p>
              <div className="input-icon"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search pairings" placeholder="Search ticker or name" value={find} onChange={(e) => setFind(e.target.value)} /></div>
              {!q && <div className="ranges">{groups.map((g) => <button type="button" key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}</div>}
              <div className="pairs" role="radiogroup" aria-label="Paired asset">
                {options.map((p) => <label key={p.symbol}><input type="radio" name="pairing" checked={pairing === p.symbol} onChange={() => setPairing(p.symbol)} /><PairIcon symbol={p.symbol} /><span className="clip"><b>{p.symbol}</b><br /><span className="muted">{p.name}</span></span></label>)}
              </div>
              {!options.length && <p className="muted">No pairings match “{find.trim()}”.</p>}
            </section>

            <section className="panel">
              <Fold title="Social links" note="Optional">
                {([['website', 'Website', 'https://example.com'], ['x', 'X', 'https://x.com/yourcoin'], ['telegram', 'Telegram', 'https://t.me/yourcoin']] as const).map(([k, label, hint]) => (
                  <label key={k}>{label}<input {...aria(k)} type="url" placeholder={hint} value={links[k]} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} />{issue(k)}</label>
                ))}
              </Fold>
            </section>

            <section className="panel">
              <h2>Launch settings</h2><p className="hint">The defaults are ready. Adjust only what you need.</p>
              <Fold title="Share the earnings" note={`You receive ${mine}%`}>
                <p className="hint">Who receives trading fees.</p>
                <div className="receiver"><span>{account ? `You (${short(account)})` : 'You'}</span><b>{mine}%</b></div>
                {others.map((o, i) => (
                  <div className="receiver" key={o.id}>
                    <input aria-label={`Receiver ${i + 1} address`} placeholder="Wallet address" value={o.address} onChange={(e) => setOthers(others.map((x) => x.id === o.id ? { ...x, address: e.target.value } : x))} />
                    <input aria-label={`Receiver ${i + 1} percent`} type="number" min="0" max="100" placeholder="%" value={o.percent} onChange={(e) => setOthers(others.map((x) => x.id === o.id ? { ...x, percent: e.target.value } : x))} />
                    <button type="button" className="icon" aria-label={`Remove receiver ${i + 1}`} onClick={() => setOthers(others.filter((x) => x.id !== o.id))}><X size={16} /></button>
                  </div>
                ))}
                <button {...aria('recipients')} aria-invalid={undefined} type="button" className="btn outline" onClick={() => setOthers([...others, { id: nextId.current++, address: '', percent: '' }])}><Plus size={16} />Add receiver</button>
                {issue('recipients')}
              </Fold>
              <Fold title="Auto buyback" note={buyback ? `${buyback}% of fees` : 'Off'}>
                <p className="hint">Use part of the trading fees to buy the coin back. The rest goes to your receivers.</p>
                <Slider label="Share of fees" value={buyback} max={100} step={5} onChange={setBuyback} />
              </Fold>
              <Fold title="Pre-buy" note={prebuy ? `${prebuy}% of supply` : `Off · up to ${config.maxPrebuyPercent}%`}>
                <p className="hint">Buy part of the supply for yourself in the same transaction, at launch.</p>
                <Slider label="Share of supply" value={prebuy} max={config.maxPrebuyPercent} step={0.5} onChange={setPrebuy} />
                {prebuy > 0 && <p className="row"><span className="muted">Estimated cost</span><b>{cost === undefined ? '–' : `${amount(cost)} ${pairing}`}</b></p>}
              </Fold>
              <Fold title="Vesting" note={vesting ? `${vesting}% over ${config.vestingLabel}` : `Off · up to ${config.maxVestingPercent}%`}>
                <p className="hint">Set aside part of the supply, released evenly over {config.vestingLabel}.</p>
                <Slider label="Share of supply" value={vesting} max={config.maxVestingPercent} onChange={setVesting} />
              </Fold>
            </section>
          </div>

          <aside className="preview">
            <section className="panel">
              <h2 className="muted">Preview</h2>
              <div className="preview-img">{image && image !== brokenImage ? <img src={image} alt="" /> : <><ImageIcon size={30} />Your coin image</>}</div>
              <h3 className="clip">{name || 'Your coin'}</h3><span className="muted">${symbol || 'TICKER'}</span>
              <dl className="lines">
                <div><dt>Network</dt><dd>{config.networkName}</dd></div>
                <div><dt>Paired with</dt><dd className="inline"><PairIcon symbol={pairing} />{pairing}</dd></div>
                <div><dt>Auto buyback</dt><dd>{buyback}% of fees</dd></div>
                {prebuy > 0 && <div><dt>Pre-buy</dt><dd>{prebuy}%</dd></div>}
                {vesting > 0 && <div><dt>Vesting</dt><dd>{vesting}%</dd></div>}
              </dl>
              <h4 className="muted">Earnings recipients</h4>
              <dl className="lines"><div><dt>You</dt><dd>{mine}%</dd></div>{others.map((o) => <div key={o.id}><dt>{o.address ? short(o.address) : 'Receiver'}</dt><dd>{Number(o.percent) || 0}%</dd></div>)}</dl>
            </section>
            {account ? <button className="btn large full" disabled={busy}>{busy ? 'Launching…' : 'Launch coin'}</button> : <ConnectButton className="btn large full" />}
          </aside>
        </div>
      </form>
    </main>
  )
}
