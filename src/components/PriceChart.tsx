import { locale, t } from '../lib/i18n'
import { useEffect, useRef, useState } from 'react'
import { config } from '../config'
import { price as money } from '../lib/format'
import type { PricePoint } from '../lib/types'

const H = 280, TOP = 16, BOTTOM = 28, RIGHT = 74

export default function PriceChart({ points }: { points: PricePoint[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const prices = points.map((p) => p.price)
  let low = Math.min(...prices), high = Math.max(...prices)
  const pad = (high - low) * 0.08 || high * 0.1
  low = Math.max(0, low - pad); high += pad
  const plot = width - RIGHT
  const x = (i: number) => (i / (points.length - 1)) * plot
  const y = (p: number) => TOP + (1 - (p - low) / (high - low)) * (H - TOP - BOTTOM)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.price).toFixed(1)}`).join('')
  const span = points[points.length - 1].time - points[0].time
  const label = (time: number, full = false) => new Date(time).toLocaleString(locale(),
    full ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
      : span <= 86_400_000 * 1.01 ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric' })
  const last = points.length - 1
  const move = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left
    setAt(Math.max(0, Math.min(last, Math.round(((clientX - left) / plot) * last))))
  }
  const key = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setAt((i) => Math.max(0, Math.min(last, (i ?? last) + (e.key === 'ArrowLeft' ? -1 : 1))))
  }
  const shown = at === null ? null : points[at]

  return (
    <div className="chart" ref={box} tabIndex={0} role="group" aria-label={t('Price chart, from {0} to {1}. Use the arrow keys to read values.', money(prices[0]), money(prices[last]))}
      onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
      <svg width={width} height={H} aria-hidden="true">
        {[0.1, 0.5, 0.9].map((f) => {
          const p = low + (high - low) * f
          return <g key={f}><line x1="0" x2={plot} y1={y(p)} y2={y(p)} className="grid" /><text x={width} y={y(p) + 4} textAnchor="end">{money(p)}</text></g>
        })}
        <path d={`${line}L${plot} ${H - BOTTOM}L0 ${H - BOTTOM}Z`} className="area" />
        <path d={line} className="line" />
        <text x="0" y={H - 6}>{label(points[0].time)}</text>
        <text x={plot / 2} y={H - 6} textAnchor="middle">{label(points[Math.floor(last / 2)].time)}</text>
        <text x={plot} y={H - 6} textAnchor="end">{t('Now')}</text>
        {at !== null && shown && <><line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} className="cross" /><circle cx={x(at)} cy={y(shown.price)} r="5" className="dot" /></>}
      </svg>
      {config.demo && <span className="chart-note">{t('Simulated')}</span>}
      {at !== null && shown && (
        <div className="tip" role="status" style={{ left: Math.max(0, Math.min(width - 150, x(at) + (x(at) > plot / 2 ? -158 : 12))) }}>
          <b>{money(shown.price)}</b><span className="muted">{label(shown.time, true)}</span>
        </div>
      )}
    </div>
  )
}
