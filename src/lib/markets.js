// Typical full weekday sessions for shares. Split sessions preserve lunch breaks.
// A time conversion is never used to infer whether a venue is open.
export const venues = [
  [
    'NYSE',
    'America/New_York',
    'USD',
    ['09:30', '16:00'],
    'https://www.nyse.com/markets/hours-calendars',
  ],
  [
    'Nasdaq',
    'America/New_York',
    'USD',
    ['09:30', '16:00'],
    'https://www.nasdaq.com/market-activity/stock-market-holiday-schedule',
  ],
  [
    'London Stock Exchange',
    'Europe/London',
    'GBP',
    ['08:00', '16:30'],
    'https://www.londonstockexchange.com/en/resources/faqs/personal-investing',
  ],
  [
    'BME · Madrid',
    'Europe/Madrid',
    'EUR',
    ['09:00', '17:30'],
    'https://www.bolsasymercados.es/en/bme-exchange/trading-hours.html',
  ],
  [
    'Tokyo Stock Exchange',
    'Asia/Tokyo',
    'JPY',
    ['09:00', '11:30', '12:30', '15:30'],
    'https://www.jpx.co.jp/english/equities/trading/domestic/01.html',
  ],
  [
    'Hong Kong · HKEX',
    'Asia/Hong_Kong',
    'HKD',
    ['09:30', '12:00', '13:00', '16:00'],
    'https://www.hkex.com.hk/Services/Trading-hours-and-Severe-Weather-Arrangements/Trading-Hours/Securities-Market?sc_lang=en',
  ],
  [
    'Korea Exchange · KRX',
    'Asia/Seoul',
    'KRW',
    ['09:00', '15:30'],
    'https://data.krx.co.kr/contents/MDC/MAIN/main/index.cmd?locale=en',
  ],
]

// Convert the same example weekday in each market. Use IANA time zones because
// Europe and the US change their clocks on different weekends.
const day = 86400000
export function exampleDate(now = new Date()) {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 2)
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1)
  return d
}
function wallTime(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ms)
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
}
export function localHour(date, time, zone, destination) {
  const [hour, minute] = time.split(':').map(Number)
  const nominal = date.getTime() + (hour * 60 + minute) * 60000
  const utc = nominal + (nominal - wallTime(nominal, zone))
  const local = wallTime(utc, destination)
  const offset = Math.floor((local - date.getTime()) / day)
  return (
    new Date(local).toISOString().slice(11, 16) + (offset ? (offset < 0 ? ' (−1)' : ' (+1)') : '')
  )
}

// Both returns are percentages. The fee applies to each of two conversions.
export function euroValue(stock, currency, fee) {
  return 1000 * (1 + stock / 100) * (1 + currency / 100) * (1 - fee / 100) ** 2
}
