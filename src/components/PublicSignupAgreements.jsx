/**
 * Public registration declaration. The caller must pass the exact approved release
 * versions after resolvePublicSignup; this is never rendered for unapproved drafts.
 */
import { useLanguage } from '../lib/language-context.js'
import { legalDocuments } from '../lib/legal-documents.js'
import { RiskDisclosureText } from './RiskDisclosure.jsx'
import { RISK_ACKNOWLEDGEMENT } from '../lib/risk-disclosure.js'

export default function PublicSignupAgreements({ release, checked, onChange }) {
  const { language, t } = useLanguage()
  const copy = legalDocuments[language] || legalDocuments.en
  const sections = [
    ['policies', copy.privacy, t('I have read the policies and privacy notice.')],
    ['agreement', copy.terms, t('I am at least 18 and accept the user agreement.')],
    ['risk', copy.risk, t(RISK_ACKNOWLEDGEMENT)],
  ]
  return (
    <fieldset className="space-y-2 text-sm text-neutral-300">
      <legend className="mb-2 font-semibold">{t('Open and acknowledge all three documents')}</legend>
      {sections.map(([key, doc, label]) => (
        <details key={key} className="rounded-xl border border-brand-line p-3">
          <summary className="cursor-pointer font-semibold">
            {doc.title} {checked[key] ? '✓' : ''}
          </summary>
          <div className="mt-3 space-y-3 leading-relaxed">
            <small>v{release[key]}</small>
            {key === 'risk' && <RiskDisclosureText />}
            {doc.sections.map(([title, body]) => (
              <section key={title}>
                <h3 className="font-semibold">{title}</h3>
                <p>{body}</p>
              </section>
            ))}
            {key === 'policies' && (
              <details>
                <summary className="cursor-pointer font-semibold">{copy.storage.title}</summary>
                {copy.storage.sections.map(([title, body]) => (
                  <section key={title} className="mt-2">
                    <h3 className="font-semibold">{title}</h3>
                    <p>{body}</p>
                  </section>
                ))}
              </details>
            )}
          </div>
          <label className="mt-3 flex items-start gap-3 border-t border-brand-line pt-3 font-semibold">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-emerald-500"
              checked={!!checked[key]}
              onChange={(event) => onChange({ ...checked, [key]: event.target.checked })}
            />
            {label}
          </label>
        </details>
      ))}
    </fieldset>
  )
}
