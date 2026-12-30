import { useLanguage } from '../lib/language-context.js'

// Use the same assessed components as the server. Zero is a score, null is missing.
export default function Alignment({ score, compact = false }) {
  const { language, locale, t } = useLanguage()
  const es = language === 'es'
  const parts = score.parts.filter((part) => Number.isFinite(part.points))
  const explanation = (
    <p className="text-sm leading-relaxed text-neutral-300">
      {es
        ? 'El primer número suma los puntos obtenidos. El segundo suma los máximos de los indicadores con datos. Un dato ausente se omite y un cero sí cuenta. La capitalización es un filtro aparte. Un requisito sin verificar deja el resultado provisional.'
        : 'The first number adds up the points earned. The second adds up the maximum for each indicator with data. Missing indicators drop out, but zero scores count. Market cap is a separate filter. Any unverified requirement keeps the result provisional.'}
    </p>
  )
  if (!compact) return <div className="mt-3">{explanation}</div>
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer py-2 font-semibold text-brand-emerald-soft">
        {es ? 'Cómo se calcula la puntuación' : 'How this score works'}
      </summary>
      {explanation}
      <dl className="mt-2 divide-y divide-brand-line">
        {parts.map(({ label, points, max }) => (
          <div key={label} className="flex justify-between gap-3 py-2">
            <dt>{t(label)}</dt>
            <dd className="tabular-nums">
              {points.toLocaleString(locale)} / {max}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-brand-muted">
        {es
          ? 'Mide el ajuste a la estrategia. No predice la rentabilidad ni la probabilidad de ganar.'
          : 'This measures strategy fit. It does not predict returns or the probability of a gain.'}
      </p>
    </details>
  )
}
