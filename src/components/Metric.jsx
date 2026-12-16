export default function Metric({ label, value, note }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 px-5 py-5">
      <dt className="text-sm text-neutral-400">{label}</dt>
      <dd className="mt-2 text-3xl font-semibold tracking-tight text-neutral-100">{value}</dd>
      <p className="mt-1 text-xs text-neutral-500">{note}</p>
    </div>
  )
}
