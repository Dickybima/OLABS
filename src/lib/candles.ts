import type { Candle, Interval } from './types'

const MINUTE = 60_000
export const intervals: Record<Interval, number> = { '1m': MINUTE, '5m': 5 * MINUTE, '15m': 15 * MINUTE, '1h': 60 * MINUTE, '4h': 240 * MINUTE, '1D': 1440 * MINUTE }

/**
 * Groups prices (oldest first) into candles. Each opens where the last one closed,
 * and stretches of time without a trade get no candle.
 */
export function toCandles(list: { time: number; price: number; volume: number }[], open: number, interval: Interval) {
  const size = intervals[interval]
  const candles: Candle[] = []
  for (const { time, price, volume } of list) {
    const start = Math.floor(time / size) * size
    let c = candles[candles.length - 1]
    if (!c || start > c.time) {
      const from = c ? c.close : open
      candles.push(c = { time: start, open: from, high: from, low: from, close: from, volume: 0 })
    }
    c.high = Math.max(c.high, price); c.low = Math.min(c.low, price); c.close = price; c.volume += volume
  }
  return candles
}
