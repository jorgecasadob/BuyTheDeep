/**
 * Client entry point
 *
 * Mounts React and the shared appearance, language and authentication providers. The dashboard
 * renders only after AuthGate grants access.
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './glass.css'
import App from './App.jsx'
import AuthGate from './components/AuthGate.jsx'
import { LanguageProvider } from './components/Language.jsx'
import { ThemeProvider } from './components/Theme.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <AuthGate>{(props) => <App {...props} />}</AuthGate>
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>,
)
