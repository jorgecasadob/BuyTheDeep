import { useState, useSyncExternalStore } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { createInstallController } from '../lib/install-app.js'

// Capture the browser event before the application mounts (it can fire early).
const installer = createInstallController(window)

export default function InstallApp() {
  const { language } = useLanguage()
  const es = language === 'es'
  const mode = useSyncExternalStore(installer.subscribe, installer.getSnapshot)
  const [help, setHelp] = useState(false)
  const [busy, setBusy] = useState(false)

  async function install() {
    if (mode === 'ios') {
      setHelp((open) => !open)
      return
    }
    setBusy(true)
    try {
      const result = await installer.install()
      if (result === 'unavailable') setHelp(true)
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'installed' || (mode === 'unavailable' && !help && !busy)) return null

  return (
    <div className="mx-auto mb-4 max-w-md space-y-2">
      {(mode === 'native' || mode === 'ios') && (
        <button
          type="button"
          className="glass-secondary min-h-11 px-4 py-2 text-sm font-semibold text-neutral-200"
          aria-expanded={mode === 'ios' ? help : undefined}
          disabled={busy}
          onClick={install}
        >
          {es ? 'Instalar Buy the Deep' : 'Install Buy the Deep'}
        </button>
      )}
      {help && (
        <p role="status" className="text-sm text-neutral-400">
          {mode === 'ios'
            ? es
              ? 'En Safari, pulsa Compartir, Añadir a pantalla de inicio y Añadir.'
              : 'In Safari, tap Share, Add to Home Screen, then Add.'
            : es
              ? 'Abre el menú de tu navegador y busca la opción de instalar la aplicación.'
              : 'Open your browser menu and look for the option to install the app.'}{' '}
          {es ? 'Necesita conexión a internet.' : 'An internet connection is required.'}
        </p>
      )}
    </div>
  )
}
