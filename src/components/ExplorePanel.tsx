import { useEffect, useRef, useState } from 'react'
import { Compass, ExternalLink, Loader2, MapPin, Utensils } from 'lucide-react'
import { exploreStop, isEmptyExplore, type Explore } from '../lib/explore'
import type { Stop } from '../types'

/**
 * Places to visit and local food for one stop, from free Wikipedia and Wikivoyage data. Loaded only when
 * the user asks, and a failure just shows a message, so the route stays fully usable.
 */
export default function ExplorePanel({ stop }: { stop: Stop }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle')
  const [data, setData] = useState<Explore | null>(null)
  const mounted = useRef(true)
  useEffect(() => () => { mounted.current = false }, [])

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && state === 'idle') {
      setState('loading')
      exploreStop(stop.name, stop.lat, stop.lng).then((r) => {
        if (!mounted.current) return
        setData(r)
        setState('done')
      })
    }
  }

  return (
    <div className="explore">
      <button className="btn link small" aria-expanded={open} onClick={toggle}>
        <Compass size={14} aria-hidden /> {open ? 'Hide' : 'Explore'} {stop.name}
      </button>

      {open && (
        <div className="explore-body" aria-live="polite">
          {state === 'loading' && <p className="muted small row"><Loader2 size={14} className="spin" aria-hidden /> Looking up {stop.name}...</p>}

          {state === 'done' && data && isEmptyExplore(data) && (
            <p className="muted small">Nothing found for "{stop.name}" right now. Check the spelling or try again later.</p>
          )}

          {state === 'done' && data && !isEmptyExplore(data) && (
            <div className="stack" style={{ gap: 12 }}>
              {data.about && (
                <p className="small">
                  {data.about}{' '}
                  {data.aboutUrl && <a href={data.aboutUrl} target="_blank" rel="noreferrer">Wikipedia<ExternalLink size={11} aria-hidden style={{ marginLeft: 2 }} /></a>}
                </p>
              )}
              {data.see.length > 0 && (
                <div>
                  <h3 className="explore-h"><MapPin size={14} aria-hidden /> Places to visit</h3>
                  <ul className="explore-list">{data.see.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              )}
              {data.nearby.length > 0 && (
                <div>
                  <h3 className="explore-h"><MapPin size={14} aria-hidden /> Nearby landmarks</h3>
                  <ul className="explore-list">
                    {data.nearby.map((p) => (
                      <li key={p.title}>
                        <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a>
                        <span className="muted small"> · {p.distanceKm} km away</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.eat.length > 0 && (
                <div>
                  <h3 className="explore-h"><Utensils size={14} aria-hidden /> Local food</h3>
                  <ul className="explore-list">{data.eat.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              )}
              <p className="muted small">From Wikipedia and Wikivoyage (CC BY-SA). Suggestions only; they never affect any amounts.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
