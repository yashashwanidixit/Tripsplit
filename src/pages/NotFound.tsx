import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export default function NotFound() {
  useDocumentTitle('Page not found')
  return (
    <div className="container" style={{ maxWidth: 520, paddingTop: 48 }}>
      <div className="card stack" style={{ alignItems: 'flex-start' }}>
        <span className="empty-icon" aria-hidden><Compass size={22} strokeWidth={1.8} /></span>
        <h1 style={{ fontSize: '1.4rem' }}>This page does not exist</h1>
        <p className="muted">The link may be old or mistyped. Head back and pick up where you left off.</p>
        <Link className="btn" to="/">Go to home</Link>
      </div>
    </div>
  )
}
