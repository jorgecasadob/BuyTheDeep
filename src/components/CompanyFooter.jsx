import { useLanguage } from '../lib/language-context.js'

// Shared by the signed-out screens and every dashboard view.
export default function CompanyFooter() {
  const { t } = useLanguage()
  return (
    <footer className="border-t border-brand-line bg-brand-base px-4 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-center text-xs leading-relaxed text-brand-muted">
      <p className="flex flex-wrap items-center justify-center gap-x-2">
        <span className="font-semibold text-brand-gold-soft">Buy The Deep™</span>
        <span>{t('Miami, Florida, USA')}</span>
      </p>
      <p className="mt-1">
        <span className="inline-block">© {new Date().getFullYear()} Caroni Trading LLC.</span>{' '}
        <span className="inline-block">{t('All rights reserved.')}</span>
      </p>
      <p className="mx-auto mt-2 max-w-2xl text-balance">
        {t(
          'When paid plans launch, we’ll donate 30% of each subscription payment to animal welfare groups in Madrid, Spain.',
        )}
      </p>
    </footer>
  )
}
