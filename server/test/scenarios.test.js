import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTarget, project, targetSummary } from '../../src/lib/scenarios.js'

test('Open target excludes missing and closed trades and gives each position equal weight', () => {
  assert.equal(parseTarget(''), null)
  assert.equal(parseTarget(' 10,25 '), 10.25)
  for (const v of ['0', '-3', '1.2.3', '1e3', '1.00001', '100001'])
    assert.throws(() => parseTarget(v))
  assert.deepEqual(
    targetSummary([
      { target_pct: '10' },
      { target_pct: 20 },
      { target_pct: null },
      { target_pct: 42, closed_on: '2026-02-01' },
    ]),
    { open: 3, count: 2, mean: 15 },
  )
  assert.equal(targetSummary([{}]).mean, null)
})
test('Monthly deposits start earning after deposit, and gains can be negative', () => {
  assert.equal(project(1000, 100, [0])[20].value, 25000)
  const r = 1.05 ** (1 / 12)
  assert.ok(Math.abs(project(0, 100, [5])[5].value - (100 * (r ** 60 - 1)) / (r - 1)) < 1e-6)
  assert.ok(Math.abs(project(100, 0, [-10, 10])[10].value - 50 * (0.9 ** 10 + 1.1 ** 10)) < 1e-6)
  assert.ok(project(1000, 10, [-10])[5].value < 1600)
  for (const v of [[], [NaN], [-100], [101]]) assert.equal(project(100, 0, v), null)
})

test('Monthly growth series matches annual milestones for mixed and declining portfolios', () => {
  for (const rates of [[5, 7, 9, 3], [0], [-10]]) {
    const monthly = project(1000, 100, rates, { monthlyPoints: true })
    assert.equal(monthly.length, 241)
    assert.deepEqual(
      monthly.filter((_, i) => i % 12 === 0),
      project(1000, 100, rates),
    )
  }
  const mixed = project(1000, 0, [0, 0, 0, 8], { monthlyPoints: true })
  assert.ok(Math.abs(mixed[12].value - 1020) < 1e-8)
})
