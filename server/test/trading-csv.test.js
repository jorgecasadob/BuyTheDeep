import test from 'node:test'
import assert from 'node:assert/strict'
import { tradingCsv } from '../../src/lib/trading-csv.js'

test('CSV preserves closed losses, zero and blank fields without private data', () => {
  const row = {
    symbol: 'AAPL',
    opened_on: '2026-01-10',
    closed_on: '2026-01-11',
    return_pct: -1.25,
    target_pct: 5,
    origin: 'manual',
    id: 'private',
    user_id: 'private',
  }
  const csv = tradingCsv(
    [row, { ...row, return_pct: 0 }, { ...row, closed_on: null, target_pct: null }],
    'en',
  )
  assert.ok(csv.startsWith('\uFEFFTicker,'))
  assert.ok(csv.includes(',5,-1.25,Manual\r\n'))
  assert.ok(csv.includes(',5,0,Manual\r\n'))
  assert.ok(csv.endsWith(',"",,,Manual\r\n'))
  assert.ok(!csv.includes('private'))
})
test('CSV handles Spanish Excel formatting and escapes spreadsheet formulas', () => {
  const csv = tradingCsv(
    [{ practice: true, symbol: ' =1;"x"', target_pct: '10.5', origin: 'scanner' }],
    'es',
  )
  assert.ok(csv.includes(`"' =1;""x""";Práctica;Abierta`))
  assert.ok(csv.endsWith(';10,5;;Escáner\r\n'))
})
