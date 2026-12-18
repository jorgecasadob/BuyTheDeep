import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  daysBetween,
  formatReturn,
  localDate,
  summarizeTrades,
  validDate,
  validateClosing,
  validateOpening,
} from '../../src/lib/trading-log.js'
import { createTradingLogStore } from '../../src/lib/trading-log-store.js'

const today = '2026-12-16'
const opening = {
  symbol: ' nvda ',
  openedOn: '2026-12-09',
  practice: false,
  origin: 'scanner',
  shareOutcome: true,
}
test('records only the selected ticker, date, kind, source and voluntary statistics preference', () => {
  assert.deepEqual(validateOpening({ ...opening, amount: 5000 }, today), {
    symbol: 'NVDA',
    opened_on: '2026-12-09',
    origin: 'scanner',
    practice: false,
    share_outcome: true,
  })
  assert.equal(validateOpening({ ...opening, shareOutcome: false }, today).share_outcome, false)
  assert.equal(
    validateOpening({ ...opening, symbol: 'DEMO01', practice: true }, today).share_outcome,
    false,
  )
  assert.throws(() => validateOpening({ ...opening, symbol: 'DEMO01' }, today), /practice/)
  for (const override of [
    { symbol: '' },
    { symbol: '../../token' },
    { openedOn: '2026-12-17' },
    { openedOn: '2026-02-30' },
    { origin: 'broker' },
    { practice: null },
  ])
    assert.throws(() => validateOpening({ ...opening, ...override }, today))
})
test('allows positive, zero and negative reported returns including same-day closing', () => {
  for (const [input, expected] of [
    ['+10', 10],
    ['0', 0],
    ['-8.25', -8.25],
    ['-100', -100],
    ['.5', 0.5],
  ]) {
    assert.deepEqual(
      validateClosing({ openedOn: today, closedOn: today, returnPct: input }, today),
      { closed_on: today, return_pct: expected },
    )
  }
  for (const val of ['', 'NaN', 'Infinity', '10%', '1e3', '-101', '100001', '2.12345', '--1'])
    assert.throws(() =>
      validateClosing({ openedOn: today, closedOn: today, returnPct: val }, today),
    )
  assert.throws(() =>
    validateClosing({ openedOn: today, closedOn: '2026-12-15', returnPct: '10' }, today),
  )
  assert.throws(() =>
    validateClosing({ openedOn: today, closedOn: '2026-12-17', returnPct: '5' }, today),
  )
})
test('date validation and holding duration disregard timezone/DST in calendar dates', () => {
  assert.equal(validDate('2024-02-29'), true)
  assert.equal(validDate('2025-02-29'), false)
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2)
  assert.equal(daysBetween(today, today), 0)
  assert.equal(daysBetween(today, '2026-12-15'), null)
  assert.equal(localDate(new Date(2026, 11, 16, 23, 59)), today)
})
test('summaries count every closed entry including loss and flat, without inventing an amount-weighted return', () => {
  const results = [
    { closed_on: null, return_pct: null },
    { closed_on: today, return_pct: 10 },
    { closed_on: today, return_pct: '-5' },
    { closed_on: today, return_pct: 0 },
  ]
  assert.deepEqual(summarizeTrades(results), {
    open: 1,
    closed: 3,
    positive: 1,
    negative: 1,
    flat: 1,
    average: 5 / 3,
  })
  assert.equal(summarizeTrades([]).average, null)
  assert.equal(formatReturn(8.234), '+8.23%')
  assert.equal(formatReturn(-5), '-5%')
  assert.equal(formatReturn(0), '0%')
  assert.equal(formatReturn(null), '—')
})

function fakeDatabase(result) {
  const calls = []
  const query = {
    then(resolve) {
      return Promise.resolve(result).then(resolve)
    },
  }
  for (const name of [
    'select',
    'eq',
    'order',
    'range',
    'insert',
    'update',
    'delete',
    'single',
    'is',
  ]) {
    query[name] = (...args) => {
      calls.push([name, ...args])
      return query
    }
  }
  const store = createTradingLogStore(async () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }) },
    from(name) {
      calls.push(['from', name])
      return query
    },
  }))
  return { store, calls }
}
test('store uses only own rows for reads, atomic close and removal; database supplies owner ID on insert', async () => {
  let fake = fakeDatabase({ data: [], error: null })
  assert.deepEqual(await fake.store.list('user-1'), { rows: [], limited: false })
  await assert.rejects(fake.store.list('other-user'), /session changed/)
  assert.ok(
    fake.calls.some((call) => call[0] === 'eq' && call[1] === 'user_id' && call[2] === 'user-1'),
  )
  fake = fakeDatabase({ data: { id: 'trade-1' }, error: null })
  const entry = validateOpening(opening, today)
  await fake.store.open('user-1', entry)
  assert.deepEqual(fake.calls.find((c) => c[0] === 'insert')[1], entry)
  assert.equal('user_id' in entry, false)
  fake = fakeDatabase({ data: { id: 'trade-1' }, error: null })
  await fake.store.update(
    'user-1',
    'trade-1',
    { closed_on: today, return_pct: 8 },
    { onlyOpen: true },
  )
  assert.ok(fake.calls.some((c) => c[0] === 'is' && c[1] === 'closed_on' && c[2] === null))
  assert.ok(fake.calls.some((c) => c[0] === 'eq' && c[1] === 'user_id' && c[2] === 'user-1'))
  assert.ok(fake.calls.some((c) => c[0] === 'eq' && c[1] === 'id' && c[2] === 'trade-1'))
  fake = fakeDatabase({ data: { id: 'trade-1' }, error: null })
  await fake.store.remove('user-1', 'trade-1')
  assert.ok(fake.calls.some((c) => c[0] === 'eq' && c[1] === 'user_id' && c[2] === 'user-1'))
})
test('missing migration and provider errors never expose raw database values', async () => {
  const missing = fakeDatabase({
    data: null,
    error: { code: 'PGRST205', message: 'private database info' },
  })
  await assert.rejects(missing.store.list('user-1'), /database is not configured/)
  const broken = fakeDatabase({
    data: null,
    error: { code: '42501', message: 'private database info' },
  })
  await assert.rejects(broken.store.open('user-1', {}), { message: 'Unable to save the position.' })
})
test('migration has owner-only RLS, limited column grants and thresholded opt-in actual outcome views', () => {
  const sql = readFileSync(new URL('../../supabase/002_trading_log.sql', import.meta.url), 'utf8')
  assert.match(sql, /default auth\.uid\(\).*references public\.profiles\(id\) on delete cascade/)
  assert.match(sql, /alter table public\.trading_log enable row level security/i)
  assert.match(sql, /revoke all on public\.trading_log from public, anon, authenticated/i)
  for (const action of ['select', 'insert', 'update', 'delete'])
    assert.match(sql, new RegExp('for ' + action + ' to authenticated'))
  assert.match(sql, /grant insert \(symbol, opened_on, origin, practice, share_outcome\)/)
  assert.match(sql, /grant update \(opened_on, closed_on, return_pct, share_outcome\)/)
  assert.match(sql, /not practice or not share_outcome/)
  assert.equal(
    (sql.match(/where not practice and share_outcome and closed_on is not null/g) || []).length,
    2,
  )
  assert.equal((sql.match(/having count\(distinct user_id\) >= 5/g) || []).length, 2)
  assert.match(sql, /revoke all on schema buy_admin from public, anon, authenticated/)
  assert.doesNotMatch(sql, /\b(amount|shares|position_size|entry_price|exit_price)\b/)
})

test('Small gains and losses keep their sign and significant digits in both languages', () => {
  assert.equal(formatReturn(0.004), '+0.004%')
  assert.equal(formatReturn(-0.0001, 'es-ES'), '-0,0001%')
  assert.equal(formatReturn(0.0000001), '+0.0000001%')
})
