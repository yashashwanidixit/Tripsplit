import { lazy, Suspense } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth'
import { configured } from './firebase'
import { Logo, Spinner } from './components/ui'
import NotFound from './pages/NotFound'
// The landing page is what every new visitor sees first, so it ships in the first download, not as a second request.
import Landing from './pages/Landing'

// Each page is its own chunk, so a visitor only downloads the code for the screen they open.
const AppShell = lazy(() => import('./components/AppShell'))
const Login = lazy(() => import('./pages/Login'))
const Home = lazy(() => import('./pages/Home'))
const Join = lazy(() => import('./pages/Join'))
const DemoStart = lazy(() => import('./pages/DemoStart'))
const TripPage = lazy(() => import('./pages/TripPage'))

function SetupNeeded() {
  return (
    <main id="main" className="container">
      <div className="card stack">
        <h1>Firebase is not configured</h1>
        <p>Copy <code>.env.example</code> to <code>.env</code>, fill in your Firebase web app values, and restart the dev server. See the README for step-by-step instructions.</p>
      </div>
    </main>
  )
}

const SkipLink = () => <a className="skip-link" href="#main">Skip to main content</a>

export default function App() {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (!configured) return <SetupNeeded />
  if (loading) return <Spinner />

  // Signed in: everything lives inside the app shell (header + sidebar).
  if (user) {
    const from = (loc.state as { from?: string } | null)?.from ?? '/'
    return (
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Home />} />
            <Route path="/join/:code" element={<Join />} />
            <Route path="/demo" element={<DemoStart />} />
            <Route path="/trip/:id" element={<TripPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/login" element={<Navigate to={from} replace />} />
        </Routes>
      </Suspense>
    )
  }

  // Signed out: landing page and sign-in.
  const toLogin = <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return (
    <>
      <SkipLink />
      {loc.pathname !== '/' && loc.pathname !== '/demo' && (
        <header className="app-bar">
          <div className="app-bar-inner">
            <Link to="/" style={{ textDecoration: 'none' }} aria-label="Trip Split home"><Logo /></Link>
          </div>
        </header>
      )}
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/demo" element={<DemoStart />} />
          <Route path="/join/:code" element={toLogin} />
          <Route path="/trip/:id" element={toLogin} />
          <Route path="*" element={<main id="main" tabIndex={-1}><NotFound /></main>} />
        </Routes>
      </Suspense>
    </>
  )
}
