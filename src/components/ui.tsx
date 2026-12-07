import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div className="spinner" role="status" aria-label={label} />
}

export function Skeletons({ n = 3 }: { n?: number }) {
  return (
    <div className="stack" aria-busy="true">
      {Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" />)}
    </div>
  )
}

export function Empty({ icon, title, hint, children }: { icon: string; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="big" aria-hidden>{icon}</div>
      <h3 style={{ color: 'var(--ink)', marginTop: 6 }}>{title}</h3>
      {hint && <p className="small" style={{ marginTop: 4 }}>{hint}</p>}
      {children && <div style={{ marginTop: 12 }}>{children}</div>}
    </div>
  )
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="banner err row between" role="alert">
      <span>{error}</span>
      {onRetry && <button className="btn sm ghost" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Avatar({ name }: { name: string }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return (
    <span className="avatar" style={{ background: `hsl(${hue} 45% 38%)` }} aria-hidden>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}

const ToastCtx = createContext<(m: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const show = useCallback((m: string) => setMsg(m), [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2600)
    return () => clearTimeout(t)
  }, [msg])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  )
}

export const MODE_META: Record<string, { icon: string; label: string }> = {
  car: { icon: '🚗', label: 'Car / cab' },
  bus: { icon: '🚌', label: 'Bus' },
  train: { icon: '🚆', label: 'Train' },
  flight: { icon: '✈️', label: 'Flight' },
  bike: { icon: '🏍️', label: 'Bike / two-wheeler' },
  walk: { icon: '🚶', label: 'Walking' },
}

export const CAT_META: Record<string, { icon: string; label: string; color: string }> = {
  stay: { icon: '🏨', label: 'Stay', color: '#0f766e' },
  food: { icon: '🍽️', label: 'Food', color: '#f59e0b' },
  transport: { icon: '🚕', label: 'Transport', color: '#2563eb' },
  activities: { icon: '🎟️', label: 'Activities', color: '#9333ea' },
  shopping: { icon: '🛍️', label: 'Shopping', color: '#db2777' },
  other: { icon: '📦', label: 'Other', color: '#64748b' },
}
