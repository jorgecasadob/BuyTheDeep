// Inputs are percentages. Blank means no target, never a zero-return prediction.
export function parseTarget(value) {
  const raw = String(value ?? '')
    .trim()
    .replace(',', '.')
  if (!raw) return null
  if (!/^\d+(\.\d{1,4})?$/.test(raw) || Number(raw) <= 0 || Number(raw) > 100000)
    throw new RangeError('Invalid target')
  return Number(raw)
}

export function targetSummary(rows) {
  const open = rows.filter((row) => row.closed_on == null)
  const targets = open
    .map((row) => Number(row.target_pct))
    .filter((n) => Number.isFinite(n) && n > 0)
  return {
    open: open.length,
    count: targets.length,
    mean: targets.length ? targets.reduce((a, b) => a + b, 0) / targets.length : null,
  }
}

// Equal initial allocations and equal end-of-month deposits. Each holding
// compounds independently, so market weights can drift over time.
export function project(initial, monthly, rates, { monthlyPoints = false } = {}) {
  if (
    ![initial, monthly].every((x) => Number.isFinite(x) && x >= 0 && x <= 1e9) ||
    !rates.length ||
    rates.some((x) => !Number.isFinite(x) || x <= -100 || x > 100)
  )
    return null
  const factors = rates.map((x) => (1 + x / 100) ** (1 / 12))
  let balances = rates.map(() => initial / rates.length)
  const points = [{ year: 0, paid: initial, value: initial }]
  for (let m = 1; m <= 240; m++) {
    balances = balances.map((value, i) => value * factors[i] + monthly / rates.length)
    if (monthlyPoints || m % 12 === 0)
      points.push({
        year: m / 12,
        paid: initial + m * monthly,
        value: balances.reduce((a, b) => a + b, 0),
      })
  }
  return points
}
