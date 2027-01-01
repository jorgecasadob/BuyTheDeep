/**
 * Review-only legal documents. Shared footer is outside AuthGate so reading never requires a login.
 * Native dialog keeps focus within the document; no hash navigation (Supabase owns auth fragments).
 */
import { useRef, useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { legalDocuments } from '../lib/legal-documents.js'
import { RiskDisclosureText } from './RiskDisclosure.jsx'

const keys = ['privacy', 'terms', 'risk', 'storage']

export default function LegalDocuments() {
  const { language } = useLanguage()
  const copy = legalDocuments[language] || legalDocuments.en
  const [selected, setSelected] = useState('privacy')
  const dialog = useRef(null)
  const opener = useRef(null)
  const doc = copy[selected]

  function open(key, event) {
    opener.current = event.currentTarget
    setSelected(key)
    dialog.current.showModal()
  }

  return (
    <>
      <nav aria-label={copy.navigation} className="mb-3 flex flex-wrap justify-center gap-x-4">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            onClick={(event) => open(key, event)}
            className="min-h-11 text-xs text-brand-emerald-soft underline underline-offset-4"
          >
            {copy[key].title}
          </button>
        ))}
      </nav>
      <dialog
        ref={dialog}
        aria-labelledby="legal-document-title"
        onClose={() => opener.current?.focus()}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[94%] max-w-2xl overflow-y-auto rounded-2xl border border-brand-line bg-brand-panel p-5 text-left text-neutral-300 shadow-xl backdrop:bg-black/70 sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="legal-document-title" className="text-xl font-semibold text-neutral-100">
            {doc.title}
          </h2>
          <button
            type="button"
            className="glass-secondary min-h-11 shrink-0 px-4 py-2 text-sm"
            onClick={() => dialog.current.close()}
          >
            {copy.close}
          </button>
        </div>
        <p role="note" className="my-4 rounded-lg border border-brand-gold/30 p-3 text-sm text-brand-gold-soft">
          {copy.review}
        </p>
        <div className="space-y-4 text-sm leading-relaxed">
          {selected === 'risk' && <RiskDisclosureText />}
          {doc.sections.map(([title, body]) => (
            <section key={title}>
              <h3 className="mb-1 font-semibold text-neutral-100">{title}</h3>
              <p>{body}</p>
            </section>
          ))}
        </div>
      </dialog>
    </>
  )
}
