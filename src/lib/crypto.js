/** A fixed practice universe. The reference high covers the entire synthetic series. */
export function indicators(prices) {
  if (prices.length < 200 || prices.some((x) => !Number.isFinite(x) || x <= 0)) return null
  const price = prices.at(-1)
  const average = (n) => prices.slice(-n).reduce((a, b) => a + b, 0) / n
  const distance = (base) => price / base - 1
  return {
    price,
    short: distance(average(50)),
    long: distance(average(200)),
    high: distance(Math.max(...prices)),
  }
}

// No market requests or live quotes. Different cycles demonstrate both sides of the averages.
export const assets = [
  ['BTC', 'Bitcoin', 64000],
  ['ETH', 'Ethereum', 2600],
  ['SOL', 'Solana', 130],
  ['XRP', 'XRP', 1.8],
  ['BNB', 'BNB', 560],
].map(([symbol, name, base], i) => {
  const series = Array.from(
    { length: 365 },
    (_, day) =>
      base *
      (1 +
        0.23 * Math.sin(day / 48 + i * 1.6) +
        0.09 * Math.sin(day / 13 + i) +
        0.032 * Math.cos(day * 1.5 + i) +
        0.02 * Math.sin(day * 4)),
  )
  return { symbol, name, series, ...indicators(series) }
})
