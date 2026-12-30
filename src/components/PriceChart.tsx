import { locale, t } from '../lib/i18n'
import { useEffect, useRef, useState } from 'react'
import { config } from '../config'
import { percent, price as money, usd } from '../lib/format'
import type { Candle, Interval } from '../lib/types'

const H = 340, TOP = 12, BOTTOM = 26, RIGHT = 78, VOLUME = 52, SLOT = 9

/** Candles, newest on the right. As many as fit are shown; a longer interval reaches further back. */
export default function PriceChart({ candles, interval }: { candles: Candle[]; interval: Interval }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => setAt(null), [interval])

  const plot = width - RIGHT
  const list = candles.slice(-Math.floor((plot - 4) / SLOT))
  const last = list.length - 1
  const now = list[last]
  let low = Math.min(...list.map((c) => c.low)), high = Math.max(...list.map((c) => c.high))
  const pad = (high - low) * 0.06 || high * 0.05
  low = Math.max(0, low - pad); high += pad
  const floor = H - BOTTOM, base = floor - VOLUME - 8
  const busiest = Math.max(...list.map((c) => c.volume)) || 1
  const x = (i: number) => plot - (last - i + 0.5) * SLOT - 4
  const y = (p: number) => TOP + (1 - (p - low) / (high - low)) * (base - TOP)
  const tone = (c: Candle) => (c.close >= c.open ? 'rise' : 'fall')
  const label = (time: number, full = false) => new Date(time).toLocaleString(locale(), interval === '1D'
    ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
    : full || interval === '1h' || interval === '4h' ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' })
  // Time labels far enough apart to read, counted back from the newest candle.
  const every = Math.ceil(130 / SLOT)
  const ticks = list.map((_, i) => i).filter((i) => (last - i) % every === 0 && x(i) > 50)
  const move = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left
    setAt(Math.max(0, Math.min(last, last - Math.floor((plot - 4 - (clientX - left)) / SLOT))))
  }
  const key = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setAt((i) => Math.max(0, Math.min(last, (i ?? last + 1) + (e.key === 'ArrowLeft' ? -1 : 1))))
  }
  const shown = at === null ? null : list[at]
  const read = shown ?? now

  return (
    <>
      <p className="ohlc" role="status">
        <span className="muted">{label(read.time, true)}</span>
        {([['O', read.open], ['H', read.high], ['L', read.low], ['C', read.close]] as const).map(([k, v]) => <span key={k}><span className="muted">{k}</span> <b className={tone(read)}>{money(v)}</b></span>)}
        <b className={tone(read)}>{percent((read.close / read.open - 1) * 100)}</b>
        <span><span className="muted">{t('Volume')}</span> <b>{usd(read.volume)}</b></span>
      </p>
      <div className="chart" ref={box} tabIndex={0} role="group" aria-label={t('Candle chart. Latest price {0}. Use the arrow keys to read values.', money(now.close))}
        onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
        <svg width={width} height={H} aria-hidden="true">
          {[0.04, 0.35, 0.65, 0.96].map((f) => {
            const p = low + (high - low) * f
            return <g key={f}><line x1="0" x2={plot} y1={y(p)} y2={y(p)} className="grid" />{Math.abs(y(p) - y(now.close)) > 18 && <text x={plot + 8} y={y(p) + 4}>{money(p)}</text>}</g>
          })}
          {list.map((c, i) => {
            const top = y(Math.max(c.open, c.close)), tall = Math.max(1.5, y(Math.min(c.open, c.close)) - top)
            const bar = c.volume ? Math.max(1, (c.volume / busiest) * VOLUME) : 0
            return (
              <g key={c.time} className={tone(c)}>
                <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} />
                <rect x={x(i) - 3} y={top} width="6" height={tall} />
                <rect x={x(i) - 3} y={floor - bar} width="6" height={bar} className="vol" />
              </g>
            )
          })}
          {ticks.map((i) => <text key={i} x={Math.min(x(i), plot - 34)} y={H - 6} textAnchor="middle">{label(list[i].time)}</text>)}
          <g className={tone(now)}>
            <line x1="0" x2={plot} y1={y(now.close)} y2={y(now.close)} strokeDasharray="2 3" />
            <rect x={plot} y={y(now.close) - 10} width={RIGHT} height="20" rx="4" />
            <text x={plot + 8} y={y(now.close) + 4} className="tag">{money(now.close)}</text>
          </g>
          {at !== null && shown && <line x1={x(at)} x2={x(at)} y1={TOP} y2={floor} className="cross" />}
        </svg>
        {config.demo && <span className="chart-note">{t('Simulated')}</span>}
      </div>
    </>
  )
}
