import { createContext, useContext, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Home as HomeIcon, KeyRound, Plus } from 'lucide-react'
import { useAuth } from '../auth'
import { createTrip } from '../lib/db'
import { MyTripsProvider, useMyTrips } from '../shell/MyTrips'
import { Logo, TripCover } from './ui'
import { ProfileButton } from './ProfileMenu'
import NewTripModal from './NewTripModal'
import JoinModal from './JoinModal'

interface ShellActions {
  openNewTrip: () => void
  openJoin: () => void
}
const ShellCtx = createContext<ShellActions>({ openNewTrip: () => {}, openJoin: () => {} })
export const useShell = () => useContext(ShellCtx)

function Sidebar() {
  const { openNewTrip, openJoin } = useShell()
  const { summaries, loading } = useMyTrips()
  return (
    <aside className="sidebar" aria-label="Your trips">
      <nav className="side-nav">
        <NavLink to="/" end className={({ isActive }) => `side-link ${isActive ? 'on' : ''}`}>
          <HomeIcon size={18} aria-hidden /> Home
        </NavLink>
      </nav>

      <div className="side-label row between">
        <span>Your trips</span>
        <button className="icon-btn sm" onClick={openNewTrip} aria-label="New trip" title="New trip"><Plus size={15} /></button>
      </div>

      <nav className="side-trips" aria-label="Trips">
        {loading && summaries.length === 0 && <div className="skeleton" style={{ height: 40 }} />}
        {!loading && summaries.length === 0 && <p className="small muted" style={{ padding: '4px 10px' }}>No trips yet.</p>}
        {summaries.map((s) => (
          <NavLink key={s.trip.id} to={`/trip/${s.trip.id}`} className={({ isActive }) => `side-trip ${isActive ? 'on' : ''}`}>
            <TripCover name={s.trip.name} size={30} />
            <span className="grow">
              <span className="side-trip-name">{s.trip.name}</span>
              <span className="muted small">{s.trip.status === 'open' ? 'Open' : 'Closed'} · {s.members.length} people</span>
            </span>
          </NavLink>
        ))}
      </nav>

      <div className="side-foot stack" style={{ gap: 8 }}>
        <button className="btn block" onClick={openNewTrip}><Plus size={16} aria-hidden /> New trip</button>
        <button className="btn ghost block" onClick={openJoin}><KeyRound size={16} aria-hidden /> Join with a code</button>
      </div>
    </aside>
  )
}

export default function AppShell() {
  const { user, name, setName, photo, upi } = useAuth()
  const nav = useNavigate()
  const [showNew, setShowNew] = useState(false)
  const [showJoin, setShowJoin] = useState(false)

  return (
    <MyTripsProvider>
      <ShellCtx.Provider value={{ openNewTrip: () => setShowNew(true), openJoin: () => setShowJoin(true) }}>
        <a className="skip-link" href="#main">Skip to main content</a>
        <header className="app-bar">
          <div className="app-bar-inner wide">
            <Link to="/" style={{ textDecoration: 'none' }} aria-label="Trip Split home"><Logo /></Link>
            <span className="grow" />
            <ProfileButton />
          </div>
        </header>
        <div className="shell">
          <Sidebar />
          <main id="main" tabIndex={-1} className="shell-main"><Outlet /></main>
        </div>

        {showNew && (
          <NewTripModal
            defaultName={name}
            onClose={() => setShowNew(false)}
            onCreate={async (n, t) => {
              setName(n)
              const id = await createTrip(user!.uid, n, t, photo, upi)
              setShowNew(false)
              nav(`/trip/${id}`)
            }}
          />
        )}
        {showJoin && <JoinModal onClose={() => setShowJoin(false)} />}
      </ShellCtx.Provider>
    </MyTripsProvider>
  )
}
