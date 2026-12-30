import { t } from './i18n'

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
export const usd = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : '$' + (n >= 1000 ? compact.format(n) : n.toFixed(2)))
export const count = (n: number) => compact.format(n)

/** Tiny prices as $0.0₅42 so they stay readable. */
export function price(n: number) {
  if (n >= 0.01 || n <= 0) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: n >= 1 ? 2 : 4 })
  const zeros = Math.floor(-Math.log10(n))
  const digits = Math.round(n * 10 ** (zeros + 4)).toString()
  if (zeros < 3) return '$' + n.toFixed(zeros + 3)
  return '$0.0' + String(zeros).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]) + digits.slice(0, 4)
}
export function amount(n: number) {
  if (n === 0) return '0'
  if (n >= 10_000) return compact.format(n)
  if (n < 0.000001) return '<0.000001'
  return n.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 2 : n >= 1 ? 4 : 6 })
}
export const percent = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`
/** Fee rates, without floating point noise: 0.7%, 1%, 1.25%. */
export const rate = (n: number) => `${Number(n.toFixed(2))}%`
export const short = (a: string) => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a)
export function ago(time: number) {
  const s = Math.max(0, (Date.now() - time) / 1000)
  if (s < 60) return t('{0}s', Math.floor(s))
  if (s < 3600) return t('{0}m', Math.floor(s / 60))
  if (s < 86400) return t('{0}h', Math.floor(s / 3600))
  return t('{0}d', Math.floor(s / 86400))
}
