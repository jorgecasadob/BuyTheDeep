import test from 'node:test'
import assert from 'node:assert/strict'
import { assets, indicators } from '../../src/lib/crypto.js'

test('Practice watchlist uses complete histories and never produces stock signals', () => {
  assert.deepEqual(
    assets.map((a) => a.symbol),
    ['BTC', 'ETH', 'SOL', 'XRP', 'BNB'],
  )
  for (const asset of assets) {
    assert.equal(asset.series.length, 365)
    assert.ok(asset.high <= 0 && Number.isFinite(asset.long))
    assert.equal(asset.score, undefined)
  }
})
test('Distance uses the trailing daily mean and the maximum of the whole simulation', () => {
  const sample = [400, ...Array(150).fill(200), ...Array(50).fill(100)]
  assert.deepEqual(indicators(sample), { price: 100, short: 0, long: 100 / 175 - 1, high: -0.75 })
  assert.equal(indicators([2, 4]), null)
  assert.equal(indicators([...sample, NaN]), null)
})
