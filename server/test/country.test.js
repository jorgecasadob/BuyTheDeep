import { it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COUNTRIES, COUNTRY_CODES, isCountryCode, countryName } from '../../src/lib/countries.js'

it('includes 249 unique ISO countries and territories and rejects invalid values', () => {
  assert.equal(COUNTRIES.length, 249)
  assert.equal(new Set(COUNTRY_CODES).size, 249)
  assert.equal(countryName('ES'), 'Spain')
  assert.equal(countryName(null), 'Not set')
  for (const code of ['ES', 'IT', 'VE', 'US', 'GB', 'JP']) assert.ok(isCountryCode(code))
  for (const code of ['XX', 'ZZ', 'UK', 'Spain', '']) assert.equal(isCountryCode(code), false)
})
it('uses the same country allowlist in the migration and limits edits to country only', () => {
  const sql = readFileSync(new URL('../../supabase/001_country.sql', import.meta.url), 'utf8')
  const codes = [...sql.matchAll(/'([A-Z]{2})'/g)].map((m) => m[1]).sort()
  assert.deepEqual(codes, [...COUNTRY_CODES].sort())
  assert.match(sql, /add column if not exists country_code text/i)
  assert.match(sql, /grant update \(country_code\) on public.profiles to authenticated/i)
  assert.match(sql, /using \(\(select auth.uid\(\)\) = id\)/i)
  assert.match(sql, /with check \(\(select auth.uid\(\)\) = id\)/i)
  assert.doesNotMatch(sql, /drop table|delete from/i)
})
