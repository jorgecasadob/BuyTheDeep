import { lazy, Suspense } from 'react'

// Signed-out visitors don't need scanner, charts or research code.
const App = lazy(() => import('../App.jsx'))

export default function Dashboard(props) {
  return (
    <Suspense fallback={<progress aria-label="Buy The Deep" />}>
      <App {...props} />
    </Suspense>
  )
}
