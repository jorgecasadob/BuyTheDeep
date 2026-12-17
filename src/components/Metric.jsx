/**
 * Reusable dashboard metric
 *
 * Presents a labelled value and its explanatory note without performing any financial
 * calculations.
 */

export default function Metric({ label, value, note }) {
  return (
    <div className="rounded-xl border border-brand-line bg-neutral-900/50 px-5 py-5">
      <dt className="text-sm text-neutral-400">{label}</dt>
      <dd className="mt-2 text-3xl font-semibold tracking-tight text-neutral-100">{value}</dd>
      <p className="mt-1 text-xs text-brand-muted">{note}</p>
    </div>
  )
}
