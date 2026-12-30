import { locale, t } from '../lib/i18n'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { config } from '../config'
import { percent, price as money, usd } from '../lib/format'
import type { Candle, Interval } from '../lib/types'

const H = 340, TOP = 12, BOTTOM = 26, RIGHT = 78, VOLUME = 52, GAP = 4
/** Width of one candle with its spacing, in pixels: how far zoom goes, and where it starts. */
const SLOT = 9, SMALLEST = 2, LARGEST = 48

/** Candles, newest on the right. Drag to move through time; scroll, pinch or use the buttons to zoom. */
export default function PriceChart({ candles, interval }: { candles: Candle[]; interval: Interval }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  // `end` counts candles between the right edge and the newest one; below zero leaves room after it.
  const [view, setView] = useState({ slot: SLOT, end: 0 })
  const plot = width - RIGHT, room = plot - GAP
  const last = candles.length - 1
  const now = candles[last]
  const limit = ({ slot, end }: { slot: number; end: number }) => {
    const s = Math.max(SMALLEST, Math.min(LARGEST, slot))
    return { slot: s, end: Math.max(-room / s / 2, Math.min(Math.max(0, candles.length - 3), end)) }
  }
  const { slot, end } = limit(view)
  const pan = (px: number) => setView((v) => { const c = limit(v); return limit({ ...c, end: c.end + px / c.slot }) })
  /** Zooms while keeping the candle at `px` in place. */
  const zoom = (by: number, px = room) => setView((v) => {
    const c = limit(v), to = limit({ ...c, slot: c.slot * by }).slot
    return limit({ slot: to, end: c.end + (room - px) * (1 / c.slot - 1 / to) })
  })
  useEffect(() => { setAt(null); setView((v) => ({ ...v, end: 0 })) }, [interval])
  // A new candle must not push away the older part someone is looking at.
  const newest = useRef({ interval, time: now.time })
  useEffect(() => {
    const was = newest.current
    newest.current = { interval, time: now.time }
    const added = candles.filter((c) => c.time > was.time).length
    if (was.interval === interval && added) setView((v) => (v.end > 0 ? { ...v, end: v.end + added } : v))
  }, [now.time, interval])
  // React listens to the wheel passively, which cannot stop the page from scrolling along.
  const wheel = useRef<(e: WheelEvent) => void>(undefined)
  wheel.current = (e) => {
    e.preventDefault()
    setAt(null)
    const unit = e.deltaMode === 1 ? 16 : 1
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) pan(-e.deltaX * unit)
    else zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * unit)) * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - box.current!.getBoundingClientRect().left)
  }
  useEffect(() => {
    const el = box.current!, on = (e: WheelEvent) => wheel.current!(e)
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [])

  const from = Math.max(0, Math.floor(last - end - room / slot)), to = Math.min(last, Math.ceil(last - end))
  const list = candles.slice(from, to + 1)
  let low = Math.min(...list.map((c) => c.low)), high = Math.max(...list.map((c) => c.high))
  const pad = (high - low) * 0.06 || high * 0.05
  low = Math.max(0, low - pad); high += pad
  const floor = H - BOTTOM, base = floor - VOLUME - 8
  const busiest = Math.max(...list.map((c) => c.volume)) || 1
  const x = (i: number) => room - (last - end - i + 0.5) * slot
  const body = Math.max(1, slot * 0.68)
  const y = (p: number) => TOP + (1 - (p - low) / (high - low)) * (base - TOP)
  const tone = (c: Candle) => (c.close >= c.open ? 'rise' : 'fall')
  const label = (time: number, full = false) => new Date(time).toLocaleString(locale(), interval === '1D'
    ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
    : full || interval === '1h' || interval === '4h' ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' })
  // Time labels far enough apart to read, counted back from the newest candle.
  const every = Math.ceil(130 / slot)
  const ticks = list.map((_, i) => from + i).filter((i) => (last - i) % every === 0 && x(i) > 50 && x(i) < plot)
  // The latest price keeps its label at the edge while its line is out of view.
  const level = Math.max(TOP, Math.min(base, y(now.close)))
  const point = (clientX: number) => {
    const px = clientX - box.current!.getBoundingClientRect().left
    setAt(Math.max(from, Math.min(to, Math.floor(last - end + 1 - (room - px) / slot))))
  }
  const fingers = useRef(new Map<number, number>())
  const dragged = useRef(false)
  const [grabbing, setGrabbing] = useState(false)
  const down = (e: React.PointerEvent) => {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    if (!fingers.current.size) dragged.current = false
    fingers.current.set(e.pointerId, e.clientX)
    setGrabbing(true)
    point(e.clientX)
  }
  const move = (e: React.PointerEvent) => {
    const all = fingers.current, was = all.get(e.pointerId)
    if (was === undefined) return point(e.clientX)
    if (all.size === 1 && !dragged.current && Math.abs(e.clientX - was) < 4) return
    dragged.current = true
    setAt(null)
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1]
    all.set(e.pointerId, e.clientX)
    if (other === undefined) return pan(e.clientX - was)
    pan((e.clientX - was) / 2)
    zoom(Math.max(24, Math.abs(e.clientX - other)) / Math.max(24, Math.abs(was - other)), (e.clientX + other) / 2 - box.current!.getBoundingClientRect().left)
  }
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); if (!fingers.current.size) setGrabbing(false) }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === '+' || e.key === '=') return zoom(1.4)
    if (e.key === '-') return zoom(1 / 1.4)
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const i = Math.max(0, Math.min(last, (at ?? to + 1) + (e.key === 'ArrowLeft' ? -1 : 1)))
    setAt(i)
    // Follow the reading when it leaves the visible part.
    if (x(i) < slot / 2) pan(slot / 2 - x(i))
    else if (x(i) > room - slot / 2) pan(room - slot / 2 - x(i))
  }
  const shown = at === null ? null : candles[at]
  const read = shown ?? now

  return (
    <>
      <p className="ohlc" role="status">
        <span className="muted">{label(read.time, true)}</span>
        {([['O', read.open], ['H', read.high], ['L', read.low], ['C', read.close]] as const).map(([k, v]) => <span key={k}><span className="muted">{k}</span> <b className={tone(read)}>{money(v)}</b></span>)}
        <b className={tone(read)}>{percent((read.close / read.open - 1) * 100)}</b>
        <span><span className="muted">{t('Volume')}</span> <b>{usd(read.volume)}</b></span>
      </p>
      <div className="chart-wrap">
      <div className={grabbing ? 'chart grabbing' : 'chart'} ref={box} tabIndex={0} role="group" aria-label={t('Candle chart. Latest price {0}. Use the arrow keys to read values, and plus or minus to zoom.', money(now.close))}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }} onBlur={() => setAt(null)} onKeyDown={key}>
        <svg width={width} height={H} aria-hidden="true">
          {[0.04, 0.35, 0.65, 0.96].map((f) => {
            const p = low + (high - low) * f
            return <g key={f}><line x1="0" x2={plot} y1={y(p)} y2={y(p)} className="grid" />{Math.abs(y(p) - level) > 18 && <text x={plot + 8} y={y(p) + 4}>{money(p)}</text>}</g>
          })}
          <svg width={plot} height={H}>
          {list.map((c, n) => {
            const i = from + n
            const top = y(Math.max(c.open, c.close)), tall = Math.max(1.5, y(Math.min(c.open, c.close)) - top)
            const bar = c.volume ? Math.max(1, (c.volume / busiest) * VOLUME) : 0
            return (
              <g key={c.time} className={tone(c)}>
                <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} />
                <rect x={x(i) - body / 2} y={top} width={body} height={tall} />
                <rect x={x(i) - body / 2} y={floor - bar} width={body} height={bar} className="vol" />
              </g>
            )
          })}
          </svg>
          {ticks.map((i) => <text key={i} x={Math.min(x(i), plot - 34)} y={H - 6} textAnchor="middle">{label(candles[i].time)}</text>)}
          <g className={tone(now)}>
            {level === y(now.close) && <line x1="0" x2={plot} y1={level} y2={level} strokeDasharray="2 3" />}
            <rect x={plot} y={level - 10} width={RIGHT} height="20" rx="4" />
            <text x={plot + 8} y={level + 4} className="tag">{money(now.close)}</text>
          </g>
          {at !== null && shown && <line x1={x(at)} x2={x(at)} y1={TOP} y2={floor} className="cross" />}
        </svg>
        {config.demo && <span className="chart-note">{t('Simulated')}</span>}
      </div>
      <div className="chart-tools" role="group" aria-label={t('Zoom')}>
        <button type="button" onClick={() => zoom(1 / 1.4)} disabled={slot <= SMALLEST} aria-label={t('Zoom out')} title={t('Zoom out')}><Minus size={16} aria-hidden="true" /></button>
        <button type="button" onClick={() => zoom(1.4)} disabled={slot >= LARGEST} aria-label={t('Zoom in')} title={t('Zoom in')}><Plus size={16} aria-hidden="true" /></button>
        {(slot !== SLOT || end !== 0) && <button type="button" onClick={() => setView({ slot: SLOT, end: 0 })} aria-label={t('Reset chart')} title={t('Reset chart')}><RotateCcw size={15} aria-hidden="true" /></button>}
      </div>
      </div>
    </>
  )
}
