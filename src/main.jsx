import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AuthGate from './components/AuthGate.jsx'
import { LanguageProvider } from './components/Language.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider><AuthGate>{props => <App {...props}/>}</AuthGate></LanguageProvider>
  </StrictMode>,
)
