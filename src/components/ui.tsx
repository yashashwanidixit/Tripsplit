import { createPortal } from 'react-dom'
import { formatMoney } from '../lib/money'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Bike, Bus, Car, Footprints, Plane, TrainFront, X, Compass, Bed, Utensils, Ticket, ShoppingBag, Package, Route as RouteIcon,
  type LucideIcon,
} from 'lucide-react'

export function Logo({ size = 20 }: { size?: number }) {
  return (
    <span className="logo">
      <span className="logo-mark"><Compass size={size} strokeWidth={2.2} aria-hidden /></span>
      <span>Trip <span className="logo-accent">Split</span></span>
    </span>
  )
}

/** Square tile with the trip's initial on a colour derived from its name. */
export function TripCover({ name, size = 44 }: { name: string; size?: number }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 360
  return (
    <span
      className="trip-cover"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${hue} 38% 38%), hsl(${(hue + 40) % 360} 42% 28%))` }}
      aria-hidden
    >
      {(name.trim()[0] ?? 'T').toUpperCase()}
    </span>
  )
}

/** Overlapping row of avatars, e.g. the people in a trip. */
export function AvatarStack({ people, max = 4, size = 28 }: { people: { name: string; photo?: string | null }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <span className="avatar-stack" aria-label={`${people.length} people`}>
      {shown.map((p, i) => <Avatar key={i} name={p.name} photo={p.photo} size={size} />)}
      {extra > 0 && <span className="avatar more" style={{ width: size, height: size, fontSize: size * 0.38 }}>+{extra}</span>}
    </span>
  )
}

/** "You get X" / "You owe X" / "Settled up". `minor` is positive when the user is owed. */
export function BalanceChip({ minor, currency }: { minor: number; currency: string }) {
  if (minor === 0) return <span className="chip gray">Settled up</span>
  return minor > 0
    ? <span className="chip good">You get {formatMoney(minor, currency)}</span>
    : <span className="chip bad">You owe {formatMoney(-minor, currency)}</span>
}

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

export function Empty({ icon: Icon = RouteIcon, title, hint, children }: { icon?: LucideIcon; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden><Icon size={22} strokeWidth={1.8} /></div>
      <h2 className="empty-title">{title}</h2>
      {hint && <p className="small muted">{hint}</p>}
      {children && <div style={{ marginTop: 14 }}>{children}</div>}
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
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose()
      if (e.key !== 'Tab' || !ref.current) return
      // Keep keyboard focus inside the dialog while it is open.
      const items = [...ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      if (items.length === 0) return e.preventDefault()
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === ref.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', h)
    document.body.style.overflow = 'hidden'
    // Focus the field marked data-autofocus (if any), otherwise the dialog itself.
    const first = ref.current?.querySelector<HTMLElement>('[data-autofocus]')
    ;(first ?? ref.current)?.focus()
    return () => {
      window.removeEventListener('keydown', h)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [onClose])
  // Rendered into <body> so no ancestor stacking context (e.g. the sticky header) can trap it below other layers.
  return createPortal(
    <div className="modal-back" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="row between modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Avatar({ name, size = 36, photo }: { name: string; size?: number; photo?: string | null }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return (
    // The initial is drawn by CSS (data-letter), so it is not a text node: assistive tech and voice control
    // see only the person's name next to the avatar, never a stray extra letter.
    <span
      className="avatar"
      data-letter={photo ? undefined : (name.trim()[0] ?? '?').toUpperCase()}
      style={{ background: `hsl(${hue} 32% 40%)`, width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {photo ? <img src={photo} alt="" width={size} height={size} /> : null}
    </span>
  )
}

/* ---------------------------- in-app confirm ---------------------------- */

interface ConfirmOpts { title: string; body?: string; confirmLabel?: string; danger?: boolean }
type ConfirmFn = (o: ConfirmOpts) => Promise<boolean>
const ConfirmCtx = createContext<ConfirmFn>(async () => false)
export const useConfirm = () => useContext(ConfirmCtx)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const ask = useCallback<ConfirmFn>((o) => new Promise((resolve) => setState({ ...o, resolve })), [])
  const done = (v: boolean) => { state?.resolve(v); setState(null) }
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {state && (
        <Modal title={state.title} onClose={() => done(false)}>
          {state.body && <p className="muted" style={{ marginBottom: 16 }}>{state.body}</p>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn ghost" onClick={() => done(false)}>Cancel</button>
            <button className={`btn ${state.danger ? 'danger' : ''}`} onClick={() => done(true)}>{state.confirmLabel ?? 'Confirm'}</button>
          </div>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  )
}

/* -------------------------------- toasts -------------------------------- */

const ToastCtx = createContext<(m: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const show = useCallback((m: string) => setMsg(m), [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 3000)
    return () => clearTimeout(t)
  }, [msg])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  )
}

/* ------------------------------ metadata -------------------------------- */

export const MODE_META: Record<string, { icon: LucideIcon; label: string }> = {
  car: { icon: Car, label: 'Car / cab' },
  bus: { icon: Bus, label: 'Bus' },
  train: { icon: TrainFront, label: 'Train' },
  flight: { icon: Plane, label: 'Flight' },
  bike: { icon: Bike, label: 'Bike / two-wheeler' },
  walk: { icon: Footprints, label: 'Walking' },
}

export const CAT_META: Record<string, { icon: LucideIcon; label: string; color: string }> = {
  stay: { icon: Bed, label: 'Stay', color: '#2f6f73' },
  food: { icon: Utensils, label: 'Food', color: '#c0782b' },
  transport: { icon: Car, label: 'Transport', color: '#3b64a8' },
  activities: { icon: Ticket, label: 'Activities', color: '#7a5aa6' },
  shopping: { icon: ShoppingBag, label: 'Shopping', color: '#b4546f' },
  other: { icon: Package, label: 'Other', color: '#6b7785' },
}
