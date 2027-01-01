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

import CompanyFooter from './components/CompanyFooter.jsx'
import Dashboard from './components/Dashboard.jsx'
import AuthGate from './components/AuthGate.jsx'
import { LanguageProvider } from './components/Language.jsx'
import { ThemeProvider } from './components/Theme.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <div role="note" style={{ textAlign: 'center', padding: '7px 12px', fontSize: '12px', background: '#183f37', color: '#f0fdf4' }}>
          Layout review · Synthetic account and votes · Do not enter real information
        </div>
        <AuthGate>{(props) => <Dashboard {...props} />}</AuthGate>
        <CompanyFooter />
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>,
)
