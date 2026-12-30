import { t } from '../lib/i18n'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { getPairing, pairings, type PairingGroup } from '../config'
import { PairIcon } from './Bits'

const groups: PairingGroup[] = ['Crypto', 'Stocks']

export default function PairPicker({ value, onChange }: { value: string; onChange: (symbol: string) => void }) {
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const q = find.trim().toLowerCase()
  const shown = pairings.filter((p) => `${p.symbol} ${p.name} ${p.group} ${t(p.group)}`.toLowerCase().includes(q))
  const current = getPairing(value)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  useEffect(() => { if (open) document.getElementById(`pair-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [open, active])

  const show = () => { setFind(''); setActive(Math.max(0, pairings.indexOf(current))); setOpen(true) }
  const pick = (symbol: string) => { onChange(symbol); setOpen(false); button.current?.focus() }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (shown.length) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (shown[active]) pick(shown[active].symbol)
    } else if (e.key === 'Escape') { setOpen(false); button.current?.focus() }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div className="picker" ref={box}>
      <button ref={button} type="button" className="field" aria-haspopup="listbox" aria-expanded={open} aria-labelledby="pair-label pair-value" onClick={() => (open ? setOpen(false) : show())}>
        <PairIcon symbol={value} /><span id="pair-value" className="clip">{current.name}{current.name !== value && <span className="muted"> {value}</span>}</span><ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="picker-menu">
          <div className="input-icon"><Search size={16} aria-hidden="true" />
            <input autoFocus role="combobox" aria-expanded="true" aria-controls="pair-list" aria-activedescendant={shown.length ? `pair-${active}` : undefined} aria-label={t('Search trading pairs')} autoComplete="off"
              placeholder={t('Search name or ticker')} value={find} onChange={(e) => { setFind(e.target.value); setActive(0) }} onKeyDown={key} />
          </div>
          <div className="picker-list" role="listbox" id="pair-list" aria-label={t('Trading pairs')}>
            {groups.map((g) => {
              const items = shown.filter((p) => p.group === g)
              return items.length > 0 && (
                <div role="group" aria-label={t(g)} key={g}>
                  <div className="picker-group" aria-hidden="true">{t(g)}</div>
                  {items.map((p) => {
                    const i = shown.indexOf(p)
                    return (
                      <div key={p.symbol} id={`pair-${i}`} role="option" aria-selected={p.symbol === value} className={i === active ? 'on' : ''} onPointerMove={() => i !== active && setActive(i)} onClick={() => pick(p.symbol)}>
                        <PairIcon symbol={p.symbol} /><span className="clip">{p.name}</span><span className="muted">{p.symbol}</span>{p.symbol === value && <Check size={16} aria-hidden="true" />}
                      </div>
                    )
                  })}
                </div>
              )
            })}
            {!shown.length && <p className="muted">{t('No pairs match “{0}”.', find.trim())}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
