import test from 'node:test'
import assert from 'node:assert/strict'
import { euroValue, exampleDate, localHour, venues } from '../../src/lib/markets.js'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('Exchange hours account for different DST weeks and previous/next-day sessions', () => {
  const opening = (date) => localHour(new Date(date), '09:30', 'America/New_York', 'Europe/Madrid')
  assert.equal(opening('2026-03-02'), '15:30')
  assert.equal(opening('2026-03-16'), '14:30')
  assert.equal(opening('2026-04-06'), '15:30')
  const monday = exampleDate(new Date(2026, 11, 19, 12))
  assert.equal(monday.toISOString().slice(0, 10), '2026-12-21')
  assert.equal(localHour(monday, '09:00', 'Asia/Tokyo', 'America/New_York'), '19:00 (−1)')
  assert.equal(localHour(monday, '16:00', 'America/New_York', 'Asia/Tokyo'), '06:00 (+1)')
  for (const [, zone, , hours, url] of venues) {
    assert.ok(url.startsWith('https://'))
    for (const time of hours) assert.equal(localHour(monday, time, zone, zone), time)
  }
})
test('FX effects compound and each conversion incurs its own fee', () => {
  assert.equal(euroValue(0, 0, 0), 1000)
  assert.equal(euroValue(10, -10, 0), 990)
  assert.equal(euroValue(0, 0, 1), 980.1)
})

test('Learn entry, six topics and both contact areas render in both languages', async () => {
  const server = await createServer({
    server: { middlewareMode: true, watch: null, ws: false },
    appType: 'custom',
  })
  try {
    const { LanguageContext } = await server.ssrLoadModule('/src/lib/language-context.js')
    const [Learn, Markets, Support, Contact] = await Promise.all(
      ['Learn', 'Markets', 'Support', 'SupportLink'].map(
        async (name) => (await server.ssrLoadModule('/src/components/' + name + '.jsx')).default,
      ),
    )
    for (const language of ['en', 'es']) {
      const value = { language, locale: language === 'es' ? 'es-ES' : 'en-US', t: (k) => k }
      const render = (Component) =>
        renderToStaticMarkup(h(LanguageContext.Provider, { value }, h(Component)))
      assert.ok(
        render(Learn).includes(
          language === 'es' ? 'Cómo funcionan los mercados' : 'How markets work',
        ),
      )
      const ownership = language === 'es' ? '¿Qué es una acción?' : 'Who owns a share?'
      const strategy =
        language === 'es' ? 'Primeros pasos con la estrategia' : 'Getting started with the strategy'
      const learn = render(Learn)
      assert.equal(learn.split(strategy).length - 1, 2)
      assert.ok(!learn.includes(ownership))
      const section = learn.split('id="getting-started"')[1].split('</article>')[0]
      assert.equal(section.match(/<summary/g).length, 4)
      assert.ok(section.includes(language === 'es' ? '42,65 de 45' : '42.65 out of 45'))
      assert.ok(
        section.includes(
          language === 'es'
            ? 'De la primera orden al swing trading'
            : 'From a first order to a swing trade',
        ),
      )
      const { MarketLesson } = await server.ssrLoadModule('/src/components/Markets.jsx')
      const expected =
        language === 'es'
          ? [
              'Tu bróker',
              'GOOGL',
              'Russell 2000',
              'Hora de la bolsa',
              'Comisión por conversión',
              'Plata física',
            ]
          : [
              'Your broker',
              'GOOGL',
              'Russell 2000',
              'Exchange time',
              'Fee per conversion',
              'Physical silver',
            ]
      expected.forEach((text, i) => {
        const lesson = renderToStaticMarkup(h(MarketLesson, { index: i, es: language === 'es' }))
        assert.ok(lesson.includes(text), text)
        if (i === 1) assert.ok(lesson.includes(ownership))
        if (i === 2) {
          assert.ok(lesson.includes('href="https://fred.stlouisfed.org/series/SP500"'))
          assert.ok(lesson.includes('KOSPI') && lesson.includes('https://data.krx.co.kr/'))
          assert.equal(lesson.split('<dt>').length - 1, 11)
        }
        if (i === 3) assert.ok(lesson.includes('Korea Exchange') && lesson.includes('KRW'))
        if (i === 3) assert.ok(lesson.includes('15:30') && lesson.includes('17:30'))
      })
      const html = render(Markets)
      assert.equal(html.match(/aria-controls="market-lesson"/g).length, expected.length)
      assert.ok(html.includes(language === 'es' ? 'Materias primas' : 'Commodities'))
      for (const Component of [Support, Contact]) {
        const content = render(Component)
        assert.ok(content.includes('mailto:'))
        assert.ok(
          content.includes(
            'href="https://www.instagram.com/caroni_trading/" target="_blank" rel="noopener noreferrer"',
          ),
        )
        assert.equal(content.split('@caroni_trading').length, 2)
      }
    }
  } finally {
    await server.close()
  }
})

test('Seoul session converts to Madrid winter and summer time', () => {
  const [, zone, currency, times] = venues.find(([name]) => name.includes('Korea Exchange'))
  assert.equal(currency, 'KRW')
  const madrid = (day) => times.map((time) => localHour(new Date(day), time, zone, 'Europe/Madrid'))
  assert.deepEqual(madrid('2026-01-15'), ['01:00', '07:30'])
  assert.deepEqual(madrid('2026-07-15'), ['02:00', '08:30'])
})
