import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth'
import { configured } from './firebase'
import { Logo, Spinner } from './components/ui'
import { ProfileButton } from './components/ProfileMenu'
import Login from './pages/Login'
import Landing from './pages/Landing'
import Home from './pages/Home'
import Join from './pages/Join'
import TripPage from './pages/TripPage'

function SetupNeeded() {
  return (
    <div className="container">
      <div className="card stack">
        <h1>Firebase is not configured</h1>
        <p>Copy <code>.env.example</code> to <code>.env</code>, fill in your Firebase web app values, and restart the dev server. See the README for step-by-step instructions.</p>
      </div>
    </div>
  )
}

export default function App() {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (!configured) return <SetupNeeded />
  if (loading) return <Spinner />

  const onLanding = !user && loc.pathname === '/'

  return (
    <>
      {!onLanding && <header className="app-bar">
        <div className="app-bar-inner">
          <Link to="/" style={{ textDecoration: "none" }} aria-label="TripSplit home"><Logo /></Link>
          <span className="grow" />
          {user && <ProfileButton />}
        </div>
      </header>}
      <Routes>
        <Route path="/login" element={user ? <Navigate to={(loc.state as { from?: string } | null)?.from ?? '/'} replace /> : <Login />} />
        <Route path="/" element={user ? <Home /> : <Landing />} />
        <Route path="/join/:code" element={user ? <Join /> : <Navigate to="/login" replace state={{ from: loc.pathname }} />} />
        <Route path="/trip/:id" element={user ? <TripPage /> : <Navigate to="/login" replace state={{ from: loc.pathname }} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
