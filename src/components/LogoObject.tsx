import { useEffect, useRef } from 'react'

// The OLABS mark in 3D, centred on its middle: x, y, radius.
const nodes = [[-278, -87, 107], [264, -187, 109], [13, 273, 109]]
const SECONDS_PER_TURN = 14
const TILT = -0.2
const CAMERA = 1500

const strokes = [{ color: 'var(--obj-lo)', width: 46, shift: 0 }, { color: 'var(--obj-mid)', width: 28, shift: -5 }, { color: 'var(--obj-hi)', width: 8, shift: -10 }]

type Point = [number, number, number]
const project = ([x, y, z]: Point) => { const s = CAMERA / (CAMERA - z); return { x: x * s, y: y * s, s } }

/** Where every ball and rod sits on screen after turning by `angle`, plus its depth. */
function pose(angle: number) {
  const at = nodes.map(([x, y]): Point => {
    const z = -x * Math.sin(angle)
    return [x * Math.cos(angle), y * Math.cos(TILT) - z * Math.sin(TILT), y * Math.sin(TILT) + z * Math.cos(TILT)]
  })
  const balls = at.map((p, i) => ({ ...project(p), r: nodes[i][2] * project(p).s, depth: p[2] }))
  const rods = at.map((a, i) => {
    const b = at[(i + 1) % 3]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const along = (d: number) => project(a.map((v, k) => v + ((b[k] - v) * d) / length) as Point)
    // Round line ends add half the width, so start about that far out: the tip then sits just inside the ball.
    const lines = strokes.map(({ width, shift }) => {
      const from = along(nodes[i][2] + width / 2 - 7), to = along(length - nodes[(i + 1) % 3][2] - width / 2 + 7)
      return { x1: from.x, y1: from.y + shift, x2: to.x, y2: to.y + shift }
    })
    return { lines, depth: (a[2] + b[2]) / 2 }
  })
  return { balls, rods }
}

const start = pose(0)

export default function LogoObject({ spin = false, className = '' }: { spin?: boolean; className?: string }) {
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!spin) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const parts = Array.from(svg.current!.querySelectorAll<SVGGElement>('[data-part]'))
    const scene = parts[0].parentNode!
    let frame = 0, last = 0, angle = 0, visible = true, order = ''

    const draw = () => {
      const { balls, rods } = pose(angle)
      balls.forEach((b, i) => {
        const el = parts[3 + i].firstElementChild!
        el.setAttribute('cx', b.x.toFixed(1)); el.setAttribute('cy', b.y.toFixed(1)); el.setAttribute('r', b.r.toFixed(1))
      })
      rods.forEach((r, i) => Array.from(parts[i].children).forEach((el, k) => {
        for (const [name, v] of Object.entries(r.lines[k])) el.setAttribute(name, v.toFixed(1))
      }))
      const sorted = [...rods, ...balls].map((p, i) => ({ i, depth: p.depth })).sort((a, b) => a.depth - b.depth)
      const next = sorted.map((p) => p.i).join()
      if (next !== order) { order = next; sorted.forEach((p) => scene.appendChild(parts[p.i])) }
    }
    const tick = (now: number) => {
      // Cap the step so returning to the tab does not make it jump.
      angle = (angle + (Math.min(now - (last || now), 50) / 1000 / SECONDS_PER_TURN) * 2 * Math.PI) % (2 * Math.PI)
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    }
    const update = () => {
      cancelAnimationFrame(frame)
      last = 0
      if (calm.matches) { angle = 0; draw() } else if (visible) frame = requestAnimationFrame(tick)
    }
    const watch = new IntersectionObserver(([e]) => { visible = e.isIntersecting; update() })
    watch.observe(svg.current!)
    calm.addEventListener('change', update)
    return () => { cancelAnimationFrame(frame); watch.disconnect(); calm.removeEventListener('change', update) }
  }, [spin])

  return (
    <svg ref={svg} className={className} viewBox="-420 -350 840 770" aria-hidden="true">
      <defs>
        <radialGradient id="node" cx=".34" cy=".28" r=".78"><stop offset="0" stopColor="var(--obj-hi)" /><stop offset=".5" stopColor="var(--obj-mid)" /><stop offset="1" stopColor="var(--obj-lo)" /></radialGradient>
      </defs>
      <g>
        {start.rods.map((r, i) => (
          <g key={`rod${i}`} data-part="rod" strokeLinecap="round">
            {strokes.map((s, k) => <line key={s.width} {...r.lines[k]} stroke={s.color} strokeWidth={s.width} />)}
          </g>
        ))}
        {start.balls.map((b, i) => <g key={`ball${i}`} data-part="ball"><circle cx={b.x} cy={b.y} r={b.r} fill="url(#node)" /></g>)}
      </g>
    </svg>
  )
}
