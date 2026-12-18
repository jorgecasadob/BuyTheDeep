/** Public news is independent of the fictional quote engine. Keep calendar links available during feed outages. */
import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'
export default function NewsRibbon() {
  const { t, locale } = useLanguage()
  const [news, setNews] = useState([])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(
    () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true,
  )
  const [hover, setHover] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let timer
    async function load() {
      let delay = 120000
      try {
        const response = await apiFetch('/api/news', { signal: controller.signal })
        if (response.ok) {
          const items = await response.json()
          if (Array.isArray(items) && !controller.signal.aborted) {
            setNews(items.filter((item) => !item.at || Date.parse(item.at) > Date.now()))
            // A cold cache starts a background refresh. Poll once for its result.
            const seconds = Number(response.headers.get('X-News-Poll-Seconds'))
            if (seconds > 0 && seconds <= 900) delay = seconds * 1000
          }
        }
      } catch {
        /* Calendar links remain available during network outages. */
      }
      if (!controller.signal.aborted) timer = setTimeout(load, delay)
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [])
  useEffect(() => {
    const next = Math.min(...news.filter((item) => item.at).map((item) => Date.parse(item.at)))
    if (!Number.isFinite(next)) return
    const timer = setTimeout(
      () => {
        setNews((rows) => rows.filter((item) => !item.at || Date.parse(item.at) > Date.now()))
      },
      Math.max(0, Math.min(next - Date.now(), 86400000)),
    )
    return () => clearTimeout(timer)
  }, [news])
  const items = [
    ...news,
    {
      source: 'Fed',
      title: t('Upcoming FOMC meetings and statements'),
      url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
    },
    {
      source: 'BLS',
      title: t('Employment and inflation release calendar'),
      url: 'https://www.bls.gov/schedule/',
    },
    {
      source: 'SEC',
      title: t('Company filings on EDGAR'),
      url: 'https://www.sec.gov/edgar/search/',
    },
  ]
  const count = items.length
  useEffect(() => {
    if (paused || hover) return
    const id = setInterval(() => setIndex((i) => (i + 1) % count), 8500)
    return () => clearInterval(id)
  }, [count, paused, hover])
  const current = items[index % count]
  function step(delta) {
    setPaused(true)
    setIndex((i) => (i + delta + count) % count)
  }
  const title =
    current.kind === 'scheduled'
      ? current.title === 'Employment Situation'
        ? t('Scheduled · US jobs report')
        : t('Scheduled · US inflation report')
      : current.kind === 'results'
        ? current.title + t(' · Financial results (8-K)')
        : current.kind === 'filing'
          ? current.title + t(' · Company update (8-K)')
          : current.title
  return (
    <aside
      aria-label={t('Market news')}
      className="mt-4 flex flex-wrap items-center gap-x-3 rounded-2xl border border-brand-line bg-brand-panel px-3 py-1 text-sm"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span className="text-xs font-semibold tracking-wider text-brand-emerald-soft uppercase">
        {news.length ? t('Public releases') : t('Official sources')}
      </span>
      <div className="order-last w-full overflow-hidden sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
        <a
          key={current.url + index}
          onFocus={() => setPaused(true)}
          className="market-story block py-2 hover:underline"
          target="_blank"
          rel="noopener noreferrer"
          href={current.url}
        >
          <span className="mr-2 text-xs text-neutral-400">
            {current.source}{' '}
            {current.at
              ? new Date(current.at).toLocaleString(locale, {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZoneName: 'short',
                })
              : current.date &&
                new Date(current.date + 'T00:00:00Z').toLocaleDateString(locale, {
                  timeZone: 'UTC',
                  dateStyle: 'medium',
                })}
          </span>
          {title} ↗
        </a>
      </div>
      <div className="ml-auto flex">
        <button
          className="glass-segment size-11"
          aria-label={t('Previous story')}
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <button
          className="glass-segment size-11"
          aria-label={paused ? t('Play news') : t('Pause news')}
          onClick={() => setPaused(!paused)}
        >
          {paused ? '▶' : 'Ⅱ'}
        </button>
        <button
          className="glass-segment size-11"
          aria-label={t('Next story')}
          onClick={() => step(1)}
        >
          ›
        </button>
      </div>
    </aside>
  )
}
